package com.getit.payment;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    Optional<Payment> findByAgentId(Long agentId);

    /**
     * 같은 결제수단에 아직 열려 있는 다른 결제가 있는지 본다({@code AP-PAY-002}).
     *
     * <p>있으면 승인을 발행하지 않고 미룬다. 한 카드에 두 승인이 동시에 떠 있으면 한도 판정이
     * 순서에 따라 달라져 재현되지 않는 실패가 생긴다. {@code ix_payment_method_open}을 탄다.
     */
    @Query("""
            select count(p) from Payment p
            where p.paymentMethodId = :paymentMethodId
              and p.id <> :selfId
              and p.status in (com.getit.payment.PaymentStatus.REQUESTED,
                               com.getit.payment.PaymentStatus.UNKNOWN)
            """)
    long countOpenOnPaymentMethod(
            @Param("paymentMethodId") Long paymentMethodId, @Param("selfId") Long selfId);

    /**
     * 대사 대상 — 응답이 유실된 채 남아 있는 결제. {@code ix_payment_recovery}를 탄다.
     *
     * <p>{@code unknownSince}가 오래된 것부터 집는다. 고정 폴링 일정이 아니라 "밀린 것부터"라는
     * 뜻이며, 실제 복구 수단은 폴링이 아니라 같은 멱등키 재전송이다({@code AP-PAY-006}).
     */
    @Query("""
            select p from Payment p
            where p.status = com.getit.payment.PaymentStatus.UNKNOWN
              and p.unknownSince <= :threshold
            order by p.unknownSince asc, p.id asc
            """)
    List<Payment> findUnknownBefore(@Param("threshold") Instant threshold, Limit limit);

    /**
     * 재시작 후 재개 대상 — 승인을 아직 발행하지 않은 결제({@code AP-REC-002}).
     *
     * <p>멱등키가 {@code null}이라는 것이 "아직 한 번도 승인을 발행하지 않았다"의 표지다.
     * 그 값이 커밋된 뒤에만 외부 호출이 나가기 때문이다.
     *
     * <p><b>{@code agentId}로 거른다 — {@code paymentMethodId}가 아니다.</b> 사람이 등록 카드로
     * 사는 경로도 {@code paymentMethodId}를 채우게 됐으므로 그 컬럼은 더 이상 "자동구매인가"의
     * 대리 표지가 아니다. 사람이 응답을 기다리는 결제를 배경 작업이 나중에 대신 승인하면
     * 구매자가 보지 못한 청구가 생긴다.
     *
     * <p><b>수동 경로의 미발행 건을 회수하는 장치는 지금 없다.</b> {@code OfferReservationExpiryScheduler}는
     * {@code RESERVED}만, {@code AvailableRecoveryScanner}는 {@code AVAILABLE}만 훑으므로
     * {@code REQUESTED}로 멈춘 수동 결제는 매물을 {@code PAYMENT_PENDING}에 무기한 남긴다.
     * S15P21B105-123에서 따로 다룬다.
     */
    @Query("""
            select p from Payment p
            where p.status = com.getit.payment.PaymentStatus.REQUESTED
              and p.providerIdempotencyKey is null
              and p.agentId is not null
              and p.createdAt <= :threshold
            order by p.createdAt asc, p.id asc
            """)
    List<Payment> findUnissuedBefore(@Param("threshold") Instant threshold, Limit limit);
}
