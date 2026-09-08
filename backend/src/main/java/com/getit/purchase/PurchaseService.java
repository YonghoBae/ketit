package com.getit.purchase;

import com.getit.common.security.CurrentUserProvider;
import com.getit.common.time.Kst;
import com.getit.common.time.Utc;
import com.getit.contract.CardPaymentGateway;
import com.getit.contract.ProviderOutcome;
import com.getit.order.Order;
import com.getit.order.OrderRepository;
import com.getit.payment.Payment;
import com.getit.payment.PaymentFinalizer;
import com.getit.payment.PaymentRepository;
import com.getit.purchase.dto.PurchaseListingRequest;
import com.getit.purchase.dto.PurchaseOfferRequest;
import com.getit.purchase.dto.PurchaseResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * 수동구매·제안가 결제의 <b>트랜잭션 밖</b> 절차. 정본은 docs/api/trade-api.md §4다.
 *
 * <p>순서는 자동구매와 같다 — 선점 커밋 → 멱등키 커밋 → 확정 호출 1회 → 결과 트랜잭션. 다른
 * 점은 둘뿐이다. 카드 정보를 서버가 갖지 않고 위젯이 발급한 {@code paymentKey}로 확정한다는 것,
 * 그리고 <b>사람이 응답을 기다린다</b>는 것이다.
 *
 * <p>두 번째 차이가 미확정 처리를 갈라 놓는다. 자동구매는 {@code UNKNOWN}으로 두고 대사
 * 스케줄러가 나중에 집지만, 여기서는 같은 결과 트랜잭션에서 곧바로 {@code REVIEW_REQUIRED}까지
 * 옮긴다. 그래야 202 응답이 실제 DB 상태와 같은 것을 말한다(§4.3).
 *
 * <p><b>이 클래스에 트랜잭션이 없다.</b> 경계는 {@link PurchaseClaimService}와
 * {@link PaymentFinalizer}에 있고, 그래야 외부 호출이 트랜잭션 안으로 들어갈 수 없다.
 */
@Service
public class PurchaseService {

    private static final Logger log = LoggerFactory.getLogger(PurchaseService.class);

    /** 자동확정은 공연 회차 시작 24시간 뒤다({@code AP-ORDER-003}). 컬럼이 아니라 파생값이다. */
    private static final Duration AUTO_CONFIRM_AFTER_SESSION_START = Duration.ofHours(24);

    private final PurchaseClaimService claimService;
    private final PaymentFinalizer finalizer;
    private final PaymentRepository paymentRepository;
    private final OrderRepository orderRepository;
    private final CardPaymentGateway cardPaymentGateway;
    private final CurrentUserProvider currentUserProvider;
    private final JdbcClient jdbcClient;

    public PurchaseService(
            PurchaseClaimService claimService,
            PaymentFinalizer finalizer,
            PaymentRepository paymentRepository,
            OrderRepository orderRepository,
            CardPaymentGateway cardPaymentGateway,
            CurrentUserProvider currentUserProvider,
            JdbcClient jdbcClient) {

        this.claimService = claimService;
        this.finalizer = finalizer;
        this.paymentRepository = paymentRepository;
        this.orderRepository = orderRepository;
        this.cardPaymentGateway = cardPaymentGateway;
        this.currentUserProvider = currentUserProvider;
        this.jdbcClient = jdbcClient;
    }

    public PurchaseResponse purchaseListing(
            Long listingId, PurchaseListingRequest request, String idempotencyKey) {
        Long buyerId = currentUserProvider.requireUserId();
        Instant now = Instant.now();

        PurchaseClaimService.Claim claim = claimService.claimListing(listingId, buyerId,
                new PurchaseClaimService.PurchaseInput(
                        request.paymentKey(), request.amount(), request.deliveryMethod(),
                        request.expectedUnitPrice(), request.pointsUsed(), idempotencyKey),
                now);

        return confirmAndBuild(claim, request.paymentKey(), request.deliveryMethod(), now);
    }

    public PurchaseResponse purchasePriceOffer(
            Long priceOfferId, PurchaseOfferRequest request, String idempotencyKey) {
        Long buyerId = currentUserProvider.requireUserId();
        Instant now = Instant.now();

        PurchaseClaimService.Claim claim = claimService.claimPriceOffer(priceOfferId, buyerId,
                new PurchaseClaimService.PurchaseInput(
                        request.paymentKey(), request.amount(), request.deliveryMethod(),
                        null, request.pointsUsed(), idempotencyKey),
                now);

        return confirmAndBuild(claim, request.paymentKey(), request.deliveryMethod(), now);
    }

    // ---- 확정 -----------------------------------------------------------

    /**
     * 선점이 커밋된 뒤의 공통 절차.
     *
     * <p>포인트로 총액을 다 낸 경우에는 <b>제공자 호출 자체가 없다</b>(§4 부수 효과 1). 0원을
     * 승인해 달라고 카드사에 물을 이유가 없고, 물으면 거절이 정상 응답으로 돌아온다.
     */
    private PurchaseResponse confirmAndBuild(
            PurchaseClaimService.Claim claim, String paymentKey, String deliveryMethod, Instant now) {

        if (claim.isFullyPaidByPoints()) {
            Long orderId = finalizer.finalizeSuccess(claim.paymentId(), null, now, claim.priceOfferId());
            return snapshot(claim, orderId, deliveryMethod);
        }

        // 이건 클라이언트 멱등키가 아니라 서버가 채번한 제공자 호출용 키다. 둘은 다른 값이다.
        String providerIdempotencyKey = finalizer.commitIdempotencyMarker(claim.paymentId());

        CardPaymentGateway.CardApproval approval;
        try {
            // ---- 외부 호출 구간. 트랜잭션 밖이며 정확히 1회다 ----
            approval = cardPaymentGateway.confirm(
                    providerIdempotencyKey, paymentKey, claim.providerOrderId(), claim.chargeAmount());
        } catch (UnsupportedOperationException e) {
            // 접점 미구현은 제공자 결과가 아니라 우리 쪽 결함이다. UNDER_REVIEW로 적으면
            // 관리자가 확인할 수 없는 건이 큐에 쌓이고, 미구현이라는 사실은 로그에만 남는다.
            throw e;
        } catch (RuntimeException e) {
            // 그 밖의 예외는 "실패"가 아니라 "모른다"다(§4.3 분류표의 기본값).
            log.warn("결제 확정 호출이 응답을 남기지 않았다. 관리자 대사로 넘긴다. payment={}",
                    claim.paymentId(), e);
            finalizer.markUnderReview(claim.paymentId(), now);
            return snapshot(claim, null, deliveryMethod);
        }

        ProviderOutcome outcome = approval.outcome();
        if (outcome == ProviderOutcome.SUCCEEDED) {
            Long orderId = finalizer.finalizeSuccess(
                    claim.paymentId(), approval.providerPaymentKey(), now, claim.priceOfferId());
            return snapshot(claim, orderId, deliveryMethod);
        }
        if (outcome == ProviderOutcome.FAILED) {
            // 명확한 거절만 여기 온다. 매물을 풀고 422로 끝낸다.
            finalizer.finalizeFailure(claim.paymentId());
            throw PurchaseErrors.paymentDeclined();
        }
        finalizer.markUnderReview(claim.paymentId(), now);
        return snapshot(claim, null, deliveryMethod);
    }

    /** 결과 트랜잭션이 커밋된 <b>뒤에</b> 읽어서 만든다. 응답과 DB가 어긋나지 않게 하려는 것이다. */
    private PurchaseResponse snapshot(
            PurchaseClaimService.Claim claim, Long orderId, String deliveryMethod) {

        Payment payment = paymentRepository.findById(claim.paymentId()).orElseThrow();
        Optional<Order> order = orderId == null
                ? Optional.empty()
                : orderRepository.findById(orderId);

        return new PurchaseResponse(
                order.map(Order::getId).orElse(null),
                order.map(o -> o.getStatus().name()).orElse(null),
                payment.getId(),
                paymentState(payment),
                claim.priceOfferId(),
                payment.getListingId(),
                payment.getUnitPrice(),
                payment.getQuantity(),
                payment.getShippingFee(),
                payment.getTotalAmount(),
                payment.getPointsUsed(),
                deliveryMethod,
                order.isPresent() ? autoConfirmAt(payment.getListingId()) : null,
                order.map(Order::getVersion).orElse(null));
    }

    /**
     * 응답이 쓰는 결제 상태 어휘. 내부 {@code payment.status}를 그대로 노출하지 않는다.
     *
     * <p>{@code UNKNOWN}과 {@code REVIEW_REQUIRED}를 사용자에게 구분해 보여줄 실익이 없고,
     * "미확정"이라는 말은 사용자가 무엇을 해야 할지 알려 주지 않는다.
     */
    private static String paymentState(Payment payment) {
        return switch (payment.getStatus()) {
            case SUCCEEDED -> "PAID";
            case FAILED -> "FAILED";
            case CANCELLED -> "CANCELLED";
            case UNKNOWN, REVIEW_REQUIRED -> "UNDER_REVIEW";
            case REQUESTED -> "AWAITING_RESULT";
        };
    }

    /** 공연 회차 시작 + 24시간. 매물은 회차를 통해서만 공연에 이어져 있다(ERD §3.7). */
    private java.time.OffsetDateTime autoConfirmAt(Long listingId) {
        return jdbcClient.sql("""
                        SELECT s.starts_at FROM listing l
                        JOIN performance_session s ON s.id = l.session_id
                        WHERE l.id = :id
                        """)
                .param("id", listingId)
                .query((rs, n) -> Utc.fromDb(rs, "starts_at"))
                .optional()
                .map(startsAt -> Kst.at(startsAt.plus(AUTO_CONFIRM_AFTER_SESSION_START)))
                .orElse(null);
    }
}
