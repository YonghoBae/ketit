package com.getit.refund;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RefundRepository extends JpaRepository<Refund, Long> {

    /** 주문당 환불 최대 하나({@code ux_refund_order}). */
    Optional<Refund> findByOrderId(Long orderId);

    Optional<Refund> findByPaymentId(Long paymentId);
}
