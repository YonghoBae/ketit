package com.getit.order;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.error.FieldErrorItem;
import com.getit.common.security.CurrentUserProvider;
import com.getit.common.time.Kst;
import com.getit.contract.NotificationService;
import com.getit.order.dto.CancelOrderRequest;
import com.getit.order.dto.OrderCancelResponse;
import com.getit.order.dto.OrderConfirmResponse;
import com.getit.order.dto.OrderDetailResponse;
import com.getit.order.dto.OrderStateResponse;
import com.getit.payment.Payment;
import com.getit.payment.PaymentRepository;
import com.getit.payment.ProviderOrderIds;
import com.getit.refund.CancellationPenalty;
import com.getit.refund.CancellationPenaltyRepository;
import com.getit.refund.Refund;
import com.getit.refund.RefundCause;
import com.getit.refund.RefundRepository;
import com.getit.settlement.Settlement;
import com.getit.settlement.SettlementRepository;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 사람이 일으키는 주문 상태 전이. 정본은 docs/api/trade-api.md §4와
 * {@code ESCROW-STATE-001~009}다.
 *
 * <h2>여덟 개의 화살표가 전부다</h2>
 * 새 전이를 만들지 않는다({@code ESCROW-STATE-008}). 문서에 없는 전이는 예외 없이 409다.
 * 특히 <b>구매자의 변심 취소는 기능 자체가 존재하지 않는다</b>({@code ESCROW-STATE-004}) —
 * "구매자는 취소할 수 없다"는 조건문이 아니라, 취소 경로의 소유 조건이 판매자라는 사실로
 * 표현된다. 구매자가 부르면 403이다.
 *
 * <p>정산 이체와 카드 취소는 여기서 <b>실행하지 않는다.</b> 행만 {@code REQUESTED}로 만들고
 * 실행은 {@code S15P21B105-49}가 한다. 그래야 이 트랜잭션 안에 외부 호출이 들어가지 않고,
 * 정산 이체를 공연 시작 +24시간 뒤로 미루는 규칙({@code ESCROW-STATE-009})도 성립한다.
 */
@Service
public class OrderService {

    /** 자동확정은 공연 회차 시작 24시간 뒤다({@code AP-ORDER-003}). 파생값이고 컬럼이 아니다. */
    private static final Duration AUTO_CONFIRM_AFTER = Duration.ofHours(24);

    private static final int REASON_MAX_LENGTH = 500;

    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final SettlementRepository settlementRepository;
    private final RefundRepository refundRepository;
    private final CancellationPenaltyRepository penaltyRepository;
    private final OrderContextReader contextReader;
    private final CurrentUserProvider currentUserProvider;
    private final NotificationService notificationService;
    private final OrderConfirmationService confirmationService;

    public OrderService(
            OrderRepository orderRepository,
            PaymentRepository paymentRepository,
            SettlementRepository settlementRepository,
            RefundRepository refundRepository,
            CancellationPenaltyRepository penaltyRepository,
            OrderContextReader contextReader,
            CurrentUserProvider currentUserProvider,
            NotificationService notificationService,
            OrderConfirmationService confirmationService) {

        this.orderRepository = orderRepository;
        this.paymentRepository = paymentRepository;
        this.settlementRepository = settlementRepository;
        this.refundRepository = refundRepository;
        this.penaltyRepository = penaltyRepository;
        this.contextReader = contextReader;
        this.currentUserProvider = currentUserProvider;
        this.notificationService = notificationService;
        this.confirmationService = confirmationService;
    }

    // ---- 조회 -----------------------------------------------------------

    @Transactional(readOnly = true)
    public OrderDetailResponse detail(Long orderId) {
        Long userId = currentUserProvider.requireUserId();
        Order order = orderRepository.findById(orderId).orElseThrow(OrderErrors::orderNotFound);
        OrderContextReader.OrderContext context = requireContext(order);
        OrderDetailResponse.Viewer viewer = viewerOf(order, context, userId);

        return OrderDetailResponse.of(
                order,
                context,
                paymentRepository.findById(order.getPaymentId()).orElse(null),
                settlementRepository.findByOrderId(orderId).orElse(null),
                refundRepository.findByOrderId(orderId).orElse(null),
                viewer,
                autoConfirmAt(context),
                Kst.at(order.getCreatedAt()));
    }

    // ---- 전이 -----------------------------------------------------------

    /**
     * 판매자의 발송·전달 표시({@code ESCROW-STATE-001}).
     *
     * <p>{@code settlement}을 만들지 않고 외부 호출도 없다. 그래서 {@code Idempotency-Key}를
     * 요구하지 않고 {@code version}만 요구한다(§1.6).
     */
    @Transactional
    public OrderStateResponse markTicketSent(Long orderId, Integer version) {
        Long userId = currentUserProvider.requireUserId();
        Order order = orderRepository.findById(orderId).orElseThrow(OrderErrors::orderNotFound);
        OrderContextReader.OrderContext context = requireContext(order);
        requireSeller(context, userId);
        requireVersion(version, order.getVersion());

        if (!order.isPaid()) {
            throw OrderErrors.orderNotMutable();
        }
        order.markTicketSent();
        orderRepository.flush();

        notificationService.notify(order.getBuyerId(), "ORDER_TICKET_SENT", orderId,
                "판매자가 티켓 전달을 표시했습니다",
                "채팅에서 전달 내용을 확인해 주세요. 구매확정 시각은 바뀌지 않습니다.",
                "/trade/" + orderId);
        return OrderStateResponse.of(order, autoConfirmAt(context));
    }

    /**
     * 구매자의 티켓 수령 확인.
     *
     * <p>판매자의 버튼 누락 때문에 거래가 {@code PAID}에 멈추지 않도록, 실제로 티켓을 받은
     * 구매자도 같은 전달 완료 상태를 기록할 수 있다. 이는 곧 구매확정이 아니며 정산도 만들지
     * 않는다.
     */
    @Transactional
    public OrderStateResponse markTicketReceived(Long orderId, Integer version) {
        Long userId = currentUserProvider.requireUserId();
        Order order = orderRepository.findById(orderId).orElseThrow(OrderErrors::orderNotFound);
        OrderContextReader.OrderContext context = requireContext(order);
        requireBuyer(order, userId);
        requireVersion(version, order.getVersion());

        if (!order.isPaid()) {
            throw OrderErrors.orderNotMutable();
        }
        order.markTicketSent();
        orderRepository.flush();

        notificationService.notify(context.sellerId(), "ORDER_TICKET_RECEIVED", orderId,
                "구매자가 티켓 수령을 확인했습니다",
                "구매확정 전까지 거래 채팅을 확인해 주세요.",
                "/trade/" + orderId);
        return OrderStateResponse.of(order, autoConfirmAt(context));
    }

    /**
     * 구매확정({@code ESCROW-STATE-002}, {@code AP-ORDER-002}).
     *
     * <p>{@code order CONFIRMED}와 {@code settlement REQUESTED}를 <b>한 트랜잭션</b>으로
     * 기록한다. 나뉘면 "확정됐는데 정산 대상이 아닌 주문"이 실재하게 된다.
     *
     * <p>이체는 여기서 나가지 않는다. 공연 전에 확정해도 이체는 공연 시작 +24시간 전에
     * 실행되지 않으므로({@code ESCROW-STATE-009}) 일찍 확정한다고 보호가 짧아지지 않는다.
     */
    @Transactional
    public OrderConfirmResponse confirm(Long orderId, Integer version) {
        Long userId = currentUserProvider.requireUserId();
        Order order = orderRepository.findById(orderId).orElseThrow(OrderErrors::orderNotFound);
        OrderContextReader.OrderContext context = requireContext(order);
        requireBuyer(order, userId);
        requireVersion(version, order.getVersion());

        if (!order.isConfirmable()) {
            throw OrderErrors.orderNotMutable();
        }
        if (contextReader.hasOpenDispute(orderId)) {
            throw OrderErrors.orderDisputed();
        }

        // 주문 측 효과는 자동확정 스케줄러와 완전히 같아야 한다(ESCROW-STATE-003).
        // 그래서 전이 자체는 공통 서비스가 소유하고, 여기서는 앞단 검사만 한다.
        Settlement settlement = confirmationService.confirmAndRequestSettlement(order, context.sellerId());
        return OrderConfirmResponse.of(order, settlement);
    }

    /**
     * 판매자 취소({@code ESCROW-STATE-005}, {@code ESCROW-PT-001}).
     *
     * <p>{@code PAID}에서만 가능하다. {@code TICKET_SENT} 이후는 구매자가 이미 이행을 받았을
     * 수 있으므로 취소가 아니라 분쟁의 영역이다.
     *
     * <p>한 트랜잭션에서 셋을 만든다 — {@code order REFUND_PENDING}, {@code refund REQUESTED},
     * {@code cancellation_penalty REQUESTED}. 실제 카드 취소와 페널티 청구는
     * {@code S15P21B105-49}가 커밋 이후에 실행한다.
     *
     * <p>페널티를 <b>같은 트랜잭션에서 만들되 별개의 행</b>으로 두는 것이 핵심이다. 청구가
     * 실패해도 환불은 그대로 진행되며, 응답의 HTTP 상태에도 영향을 주지 않는다.
     */
    @Transactional
    public OrderCancelResponse cancel(Long orderId, CancelOrderRequest request) {
        Long userId = currentUserProvider.requireUserId();
        Order order = orderRepository.findById(orderId).orElseThrow(OrderErrors::orderNotFound);
        OrderContextReader.OrderContext context = requireContext(order);
        requireSeller(context, userId);
        requireVersion(request.version(), order.getVersion());
        requireReason(request.reason());

        if (!order.isPaid()) {
            throw OrderErrors.orderNotCancellable();
        }
        Payment payment = paymentRepository.findById(order.getPaymentId()).orElseThrow();

        order.requestRefund();
        Refund refund = refundRepository.findByOrderId(orderId)
                .orElseGet(() -> refundRepository.save(Refund.requested(
                        orderId,
                        payment.getId(),
                        payment.getTotalAmount(),
                        RefundCause.SELLER_CANCEL,
                        ProviderOrderIds.nextIdempotencyKey())));

        CancellationPenalty penalty = penaltyRepository.findByOrderId(orderId)
                .orElseGet(() -> penaltyRepository.save(CancellationPenalty.requested(
                        orderId,
                        context.sellerId(),
                        payment.getTotalAmount(),
                        ProviderOrderIds.nextIdempotencyKey())));
        orderRepository.flush();

        // 취소 사유를 그대로 인용한다. 구매자가 무슨 일이 있었는지 알아야 다음 행동을 정한다.
        notificationService.notify(order.getBuyerId(), "ORDER_SELLER_CANCELLED", orderId,
                "판매자가 주문을 취소했습니다",
                "사유: " + request.reason() + " 결제하신 금액은 전액 환불됩니다.",
                "/trade/" + orderId);
        return OrderCancelResponse.of(order, refund, penalty);
    }

    // ---- 내부 -----------------------------------------------------------

    private OrderContextReader.OrderContext requireContext(Order order) {
        return contextReader.find(order.getListingId()).orElseThrow(OrderErrors::orderNotFound);
    }

    /**
     * 당사자 판정. 구매자도 판매자도 아니면 403이며 <b>존재를 숨기지 않는다</b>
     * (escrow-order-requirements.md §1.2 (c)).
     */
    private OrderDetailResponse.Viewer viewerOf(
            Order order, OrderContextReader.OrderContext context, Long userId) {

        if (currentUserProvider.require().isAdmin()) {
            return OrderDetailResponse.Viewer.ADMIN;
        }
        if (order.getBuyerId().equals(userId)) {
            return OrderDetailResponse.Viewer.BUYER;
        }
        if (context.sellerId().equals(userId)) {
            return OrderDetailResponse.Viewer.SELLER;
        }
        throw ApiException.of(ErrorCode.FORBIDDEN);
    }

    private static void requireSeller(OrderContextReader.OrderContext context, Long userId) {
        if (!context.sellerId().equals(userId)) {
            throw ApiException.of(ErrorCode.FORBIDDEN);
        }
    }

    private static void requireBuyer(Order order, Long userId) {
        if (!order.getBuyerId().equals(userId)) {
            throw ApiException.of(ErrorCode.FORBIDDEN);
        }
    }

    /** 누락은 400 {@code VERSION_REQUIRED}, 불일치는 409 {@code VERSION_CONFLICT}다(§1.12). */
    private static void requireVersion(Integer requested, int actual) {
        if (requested == null) {
            throw ApiException.of(ErrorCode.VERSION_REQUIRED);
        }
        if (requested != actual) {
            throw ApiException.of(ErrorCode.VERSION_CONFLICT);
        }
    }

    private static void requireReason(String reason) {
        if (reason == null || reason.isBlank() || reason.length() > REASON_MAX_LENGTH) {
            throw ApiException.validation(List.of(new FieldErrorItem(
                    "reason", "REASON_INVALID", "취소 사유를 1자 이상 500자 이하로 입력해 주세요.")));
        }
    }

    private static OffsetDateTime autoConfirmAt(OrderContextReader.OrderContext context) {
        return Kst.at(context.sessionStartsAt().plus(AUTO_CONFIRM_AFTER));
    }

    /**
     * SSAFY 기관거래고유번호. 요청마다 새로 채번하는 20자리 숫자다(시퀀스 §0.2).
     *
     * <p>토스 경계의 멱등키와 정반대 성질이라는 점이 중요하다 — 저쪽은 재시도마다 <b>같은</b>
     * 값을 재사용하고, 이쪽은 요청마다 <b>새</b> 값을 쓴다. 두 규칙을 섞으면 한쪽은 이중 결제,
     * 다른 쪽은 중복 거절이 난다.
     */
    private static String newInstitutionTxId() {
        StringBuilder sb = new StringBuilder(20);
        for (int i = 0; i < 20; i++) {
            sb.append(ThreadLocalRandom.current().nextInt(10));
        }
        return sb.toString();
    }
}
