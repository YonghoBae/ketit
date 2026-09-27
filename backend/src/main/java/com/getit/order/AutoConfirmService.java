package com.getit.order;

import java.time.Instant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 자동확정 한 건의 트랜잭션. 정본은 {@code ESCROW-STATE-003}·{@code AP-ORDER-003}이다.
 *
 * <p>주문 측 효과가 구매자 구매확정과 <b>완전히 같다</b> — 같은
 * {@link OrderConfirmationService}를 쓰기 때문에 코드 수준에서 같다.
 *
 * <p>스케줄러와 다른 빈인 이유는 트랜잭션 경계 때문이다. 같은 빈 안에서 자기
 * {@code @Transactional} 메서드를 부르면 프록시를 거치지 않아 경계가 사라지고, 한 건이
 * 실패할 때 배치 전체가 함께 롤백된다.
 */
@Service
public class AutoConfirmService {

    /** 자동확정은 공연 회차 시작 24시간 뒤다({@code AP-ORDER-003}). 파생값이고 컬럼이 아니다. */
    private static final java.time.Duration AUTO_CONFIRM_AFTER = java.time.Duration.ofHours(24);

    private final OrderRepository orderRepository;
    private final OrderContextReader contextReader;
    private final OrderConfirmationService confirmationService;

    public AutoConfirmService(
            OrderRepository orderRepository,
            OrderContextReader contextReader,
            OrderConfirmationService confirmationService) {

        this.orderRepository = orderRepository;
        this.contextReader = contextReader;
        this.confirmationService = confirmationService;
    }

    /**
     * 한 건을 자동확정한다.
     *
     * <p>스캔 시점과 이 트랜잭션 사이에 상태가 바뀔 수 있으므로 <b>여기서 다시 확인한다.</b>
     * 특히 그 사이 분쟁이 접수되면 확정하지 않는다 — 분쟁은 자동확정과 정산을 함께 멈춘다
     * ({@code AP-ORDER-003}).
     *
     * @return 실제로 확정했으면 {@code true}
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean confirm(Long orderId) {
        Order order = orderRepository.findById(orderId).orElse(null);
        if (order == null || !order.isAutoConfirmable()) {
            return false;
        }
        if (contextReader.hasOpenDispute(orderId)) {
            return false;
        }
        OrderContextReader.OrderContext context = contextReader.find(order.getListingId()).orElse(null);
        if (context == null) {
            return false;
        }
        // 시한을 여기서 다시 본다. 스캔 질의가 이미 걸렀지만, 그 질의에만 기대면 이 메서드는
        // 다른 곳에서 불릴 때 조기 확정을 막지 못한다 — 자동확정은 구매자의 분쟁 창을 닫는
        // 조작이므로, 시한 판정이 호출자에게 달려 있으면 안 된다(AP-ORDER-003).
        if (Instant.now().isBefore(context.sessionStartsAt().plus(AUTO_CONFIRM_AFTER))) {
            return false;
        }
        confirmationService.confirmAndRequestSettlement(order, context.sellerId());
        return true;
    }
}
