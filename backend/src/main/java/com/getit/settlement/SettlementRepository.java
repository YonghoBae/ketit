package com.getit.settlement;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SettlementRepository extends JpaRepository<Settlement, Long> {

    /** 주문당 정산 하나({@code ux_settlement_order}). 확정 재시도가 두 번째를 만들지 않게 한다. */
    Optional<Settlement> findByOrderId(Long orderId);

    /**
     * 이체를 집어 갈 정산. 조건 셋을 <b>전부</b> 만족해야 한다({@code ESCROW-STATE-009}).
     *
     * <ol>
     *   <li>아직 발행하지 않았다({@code provider_request_started_at IS NULL}).</li>
     *   <li><b>공연 시작 +24시간이 지났다.</b> 구매자가 공연 3일 전에 확정해도 그때 이체하지
     *       않는다 — 그 시각 전까지는 {@code CONFIRMED} 주문도 분쟁을 받을 수 있기 때문이다
     *       ({@code ESCROW-STATE-006}). 돈이 나간 뒤에는 되돌릴 수단이 없다.</li>
     *   <li>그 주문에 {@code OPEN} 분쟁이 없다.</li>
     *   <li><b>주문이 {@code CONFIRMED}다.</b> 정산이 생기는 경로는 구매확정과 {@code SELLER_WON}
     *       판정 둘뿐이고 둘 다 주문을 {@code CONFIRMED}로 옮긴다. 그러니 다른 상태의 주문에
     *       이체가 나간다면 그건 판정이 뒤집혔다는 뜻이다 — {@code BUYER_WON}은 주문을
     *       {@code REFUND_PENDING}으로 보내면서 환불을 만들므로, 이 조건이 없으면 같은 거래에
     *       환불과 정산이 <b>둘 다</b> 나간다. 분쟁이 {@code OPEN}인 동안만 막는 것으로는
     *       부족하다 — 판정이 끝나면 그 분쟁은 더 이상 {@code OPEN}이 아니다.</li>
     * </ol>
     *
     * <p>네이티브 질의인 이유는 {@code listing → performance_session} 조인이 필요하고
     * {@code listing}·{@code dispute}에 엔티티가 없기 때문이다(각각 BE-3, 분쟁 티켓 소유).
     */
    @Query(value = """
            SELECT s.* FROM settlement s
            JOIN `order` o ON o.id = s.order_id
            JOIN listing l ON l.id = o.listing_id
            JOIN performance_session ps ON ps.id = l.session_id
            WHERE s.status = 'REQUESTED'
              AND s.provider_request_started_at IS NULL
              AND DATE_ADD(ps.starts_at, INTERVAL 24 HOUR) <= :now
              AND o.status = 'CONFIRMED'
              AND NOT EXISTS (
                    SELECT 1 FROM dispute d WHERE d.order_id = o.id AND d.status = 'OPEN')
            ORDER BY s.created_at ASC, s.id ASC
            LIMIT :limit
            """, nativeQuery = true)
    List<Settlement> findTransferable(@Param("now") Instant now, @Param("limit") int limit);

    /**
     * 대사 대상 — 이체를 발행했는데 결과가 미확정인 정산({@code ix_settlement_recovery}).
     *
     * <p><b>재이체하지 않는다.</b> 거래 내역 조회로만 판별하고, 그래도 안 되면
     * {@code REVIEW_REQUIRED}로 넘긴다.
     */
    @Query("""
            select s from Settlement s
            where s.status = com.getit.settlement.SettlementStatus.UNKNOWN
              and s.updatedAt <= :threshold
            order by s.updatedAt asc, s.id asc
            """)
    List<Settlement> findUnknownBefore(
            @Param("threshold") Instant threshold, org.springframework.data.domain.Limit limit);
}
