package com.getit.refund;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CancellationPenaltyRepository extends JpaRepository<CancellationPenalty, Long> {

    /** 판매자 취소로 종결된 주문당 정확히 하나({@code ux_cancellation_penalty_order}). */
    Optional<CancellationPenalty> findByOrderId(Long orderId);
}
