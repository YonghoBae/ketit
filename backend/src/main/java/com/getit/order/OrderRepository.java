package com.getit.order;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderRepository extends JpaRepository<Order, Long> {

    /**
     * 결제당 주문 하나라는 불변식({@code ux_order_payment})을 애플리케이션 쪽에서 먼저 확인할 때
     * 쓴다. 확정 트랜잭션이 재시도될 때 같은 주문을 두 번 만들지 않기 위한 것이며, <b>제약을
     * 대신하지는 않는다</b> — 경합에서 최종 판정은 유니크 제약이 한다.
     */
    Optional<Order> findByPaymentId(Long paymentId);

    /** 에이전트당 주문 하나({@code ux_order_agent}). 자동구매 응답의 {@code orderId}가 이 값이다. */
    Optional<Order> findByAgentId(Long agentId);
}
