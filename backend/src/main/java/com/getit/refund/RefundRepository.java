package com.getit.refund;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RefundRepository extends JpaRepository<Refund, Long> {

    /** 주문당 환불 최대 하나({@code ux_refund_order}). */
    Optional<Refund> findByOrderId(Long orderId);

    Optional<Refund> findByPaymentId(Long paymentId);

    /**
     * 카드 취소를 집어 갈 환불.
     *
     * <p><b>정산과 달리 지연이 없다</b>({@code ESCROW-STATE-009}). 공연 시작 +24시간을 기다리는
     * 것은 판매자에게 나가는 돈뿐이고, 구매자에게 돌려주는 돈은 늦출 이유가 없다.
     */
    @Query("""
            select r from Refund r
            where r.status = com.getit.refund.RefundStatus.REQUESTED
              and r.createdAt <= :threshold
            order by r.createdAt asc, r.id asc
            """)
    List<Refund> findExecutable(@Param("threshold") Instant threshold, Limit limit);

    /**
     * 대사 대상 — 취소 응답이 유실된 환불.
     *
     * <p>복구는 <b>같은 {@code provider_idempotency_key} 재전송</b>이다(토스 경계). 정산처럼
     * 마커를 보고 판단하지 않는다 — 제공자가 원 응답을 재생해 주기 때문이다.
     */
    @Query("""
            select r from Refund r
            where r.status = com.getit.refund.RefundStatus.UNKNOWN
              and r.updatedAt <= :threshold
            order by r.updatedAt asc, r.id asc
            """)
    List<Refund> findUnknownBefore(@Param("threshold") Instant threshold, Limit limit);
}
