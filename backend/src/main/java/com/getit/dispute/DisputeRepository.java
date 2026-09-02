package com.getit.dispute;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DisputeRepository extends JpaRepository<Dispute, Long> {

    /**
     * 주문당 분쟁은 이력을 통틀어 하나다({@code ESCROW-DISPUTE-004}). 상태와 무관하게 찾는다 —
     * {@code RESOLVED}된 분쟁도 새 접수를 막는 근거다.
     */
    Optional<Dispute> findByOrderId(Long orderId);

    /**
     * 관리자 심사 큐. 오래 기다린 것부터다({@code ix_dispute_status}).
     *
     * <p>기한이 없다. {@code OPEN} 분쟁은 저절로 사라지지 않고 그동안 정산·환불이 묶여 있으므로
     * 상시 처리해야 하는 작업 큐다({@code ESCROW-DISPUTE-006}).
     */
    @Query("""
            select d from Dispute d
            where (:#{#statuses.isEmpty()} = true or d.status in :statuses)
              and (:reason is null or d.reason = :reason)
              and (:cursorCreatedAt is null
                   or d.createdAt > :cursorCreatedAt
                   or (d.createdAt = :cursorCreatedAt and d.id > :cursorId))
            order by d.createdAt asc, d.id asc
            """)
    List<Dispute> findQueue(
            @Param("statuses") List<DisputeStatus> statuses,
            @Param("reason") DisputeReason reason,
            @Param("cursorCreatedAt") java.time.Instant cursorCreatedAt,
            @Param("cursorId") Long cursorId,
            Limit limit);
}
