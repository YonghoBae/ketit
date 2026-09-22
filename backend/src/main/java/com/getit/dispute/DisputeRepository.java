package com.getit.dispute;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DisputeRepository extends JpaRepository<Dispute, Long> {

    /**
     * 주문당 분쟁은 이력을 통틀어 하나다({@code ESCROW-DISPUTE-004}). 상태와 무관하게 찾는다 —
     * {@code RESOLVED}된 분쟁도 새 접수를 막는 근거다.
     */
    Optional<Dispute> findByOrderId(Long orderId);

    List<Dispute> findAllByOrderIdInOrderByCreatedAtDesc(List<Long> orderIds);

}
