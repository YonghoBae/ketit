package com.getit.billing;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

/**
 * {@code payment_method} 저장소.
 */
public interface PaymentMethodRepository extends JpaRepository<PaymentMethod, Long> {

    /**
     * 해지 경로가 쓰는 행 잠금. 해지 판정과 에이전트 종료가 같은 결제수단에 동시에 들어오면
     * 하나만 진행해야 한다({@code AP-REG-008}).
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from PaymentMethod p where p.id = :id")
    Optional<PaymentMethod> findByIdForUpdate(@Param("id") Long id);

    /**
     * 발급 확정. <b>벌크 UPDATE인 것이 의도다</b> — 엔터티 세터로 쓰면 {@code @Version}이 함께
     * 올라가는데, §2는 등록 성공 응답의 {@code version}을 0으로 규정한다. 빌링키를 채우는 것은
     * 사용자의 변경이 아니라 서버가 등록을 확정하는 쓰기이므로 동시성 토큰을 건드리지 않는다.
     */
    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update PaymentMethod p
               set p.billingKey = :billingKey,
                   p.maskedNumber = :maskedNumber,
                   p.issuerCode = :issuerCode,
                   p.cardType = :cardType
             where p.id = :id
            """)
    void confirmIssue(
            @Param("id") Long id,
            @Param("billingKey") String billingKey,
            @Param("maskedNumber") String maskedNumber,
            @Param("issuerCode") String issuerCode,
            @Param("cardType") String cardType);

    /**
     * 본인 목록 한 페이지. 정렬은 {@code created_at DESC, id DESC}이고 커서는 그 축을 따른다.
     *
     * <p>{@code status}가 null이면 상태로 거르지 않는다.
     */
    @Query("""
            select p from PaymentMethod p
            where p.userId = :userId
              and (:status is null or p.status = :status)
              and (
                    :cursorCreatedAt is null
                 or p.createdAt < :cursorCreatedAt
                 or (p.createdAt = :cursorCreatedAt and p.id < :cursorId)
              )
            order by p.createdAt desc, p.id desc
            """)
    List<PaymentMethod> findPage(
            @Param("userId") Long userId,
            @Param("status") PaymentMethodStatus status,
            @Param("cursorCreatedAt") Instant cursorCreatedAt,
            @Param("cursorId") Long cursorId,
            Limit limit);
}
