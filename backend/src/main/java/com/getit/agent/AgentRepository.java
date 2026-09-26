package com.getit.agent;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * {@code agent} 저장소.
 */
public interface AgentRepository extends JpaRepository<Agent, Long> {

    /**
     * 본인 에이전트 목록. 정렬은 {@code created_at DESC, id DESC}이고 커서는 그 축을 따른다.
     *
     * <p>{@code statuses}가 비어 있으면 상태로 거르지 않는다. {@code performanceId}가 null이면
     * 공연으로 거르지 않는다. 커서가 없으면 처음부터 읽는다.
     */
    @Query("""
            select a from Agent a
            where a.userId = :userId
              and (:performanceId is null or a.performanceId = :performanceId)
              and (:#{#statuses.isEmpty()} = true or a.status in :statuses)
              and (
                    :cursorCreatedAt is null
                 or a.createdAt < :cursorCreatedAt
                 or (a.createdAt = :cursorCreatedAt and a.id < :cursorId)
              )
            order by a.createdAt desc, a.id desc
            """)
    List<Agent> findPage(
            @Param("userId") Long userId,
            @Param("performanceId") Long performanceId,
            @Param("statuses") List<AgentStatus> statuses,
            @Param("cursorCreatedAt") Instant cursorCreatedAt,
            @Param("cursorId") Long cursorId,
            Limit limit);

    Optional<Agent> findByIdAndUserId(Long id, Long userId);

    /** 원본이 이미 재생성됐는지({@code AP-REG-007}). {@code ux_agent_source}를 탄다. */
    boolean existsBySourceAgentId(Long sourceAgentId);

    /**
     * 회원 행을 배타 잠금으로 잡는다. 등록·재생성이 같은 회원끼리 줄을 서게 하는 자리다
     * ({@code AP-REG-010}).
     *
     * <p>잠글 대상이 (회원, 공연) 조합인데 그런 행이 없어 회원 행을 잡는다. 같은 회원의
     * 다른 공연 등록도 잠깐 기다리게 되지만 잠금 구간에 외부 호출이 없어 짧다.
     */
    @Query(value = "SELECT id FROM `user` WHERE id = :userId FOR UPDATE", nativeQuery = true)
    Optional<Long> lockOwner(@Param("userId") Long userId);

    /** 한 회원이 한 공연에 둔 에이전트 수. {@code ix_agent_user (user_id, status)}를 탄다. */
    long countByUserIdAndPerformanceIdAndStatusIn(
            Long userId, Long performanceId, java.util.Collection<AgentStatus> statuses);

    /** 결제수단 해지가 정리 대상을 찾는 축. {@code ix_agent_payment_method}를 탄다. */
    List<Agent> findByPaymentMethodIdAndStatusIn(Long paymentMethodId, List<AgentStatus> statuses);

    /**
     * 매물 트리거 매칭의 후보 에이전트. 정렬은 {@code created_at ASC, id ASC}로
     * <b>먼저 등록한 사람이 먼저</b>다({@code AP-MATCH-002}). {@code ix_agent_candidate}를 겨냥한다.
     *
     * <p>SQL 프리필터가 보는 축은 다섯뿐이다 — 상태·공연·회차·매수·최대단가({@code AP-MATCH-004}).
     * 좌석·연석·거래방식·평점 같은 나머지 조건은 {@code MatchRules}가 애플리케이션에서 판정한다.
     * JSON 배열 조건을 SQL로 내리면 인덱스를 못 타는 데다 규칙이 두 언어로 갈라진다.
     *
     * <p>{@code sessionId is null}인 에이전트는 그 공연의 전 회차를 받는다.
     *
     * <p>만료시각이 지난 에이전트를 여기서 거르지 않는 것은 의도적이다. 만료는 만료 스케줄러가
     * 소유하는 전이이고, 조건부 선점이 어차피 {@code status = 'ACTIVE'}에서만 성립한다.
     */
    @Query("""
            select a from Agent a
            where a.status = com.getit.agent.AgentStatus.ACTIVE
              and a.performanceId = :performanceId
              and (a.sessionId is null or a.sessionId = :sessionId)
              and a.quantity = :quantity
              and a.maxUnitPrice >= :unitPrice
            order by a.createdAt asc, a.id asc
            """)
    List<Agent> findCandidates(
            @Param("performanceId") Long performanceId,
            @Param("sessionId") Long sessionId,
            @Param("quantity") int quantity,
            @Param("unitPrice") int unitPrice,
            Limit limit);

    /**
     * 만료 대상 — 만료시각이 지난 {@code ACTIVE} 에이전트({@code ix_agent_expiry}).
     *
     * <p>{@code PAYMENT_PENDING}은 애초에 조회되지 않는다. 진행 중인 승인은 그대로 확정하고
     * 만료로 되돌리지 않는다(SEQ-11).
     */
    @Query("""
            select a.id from Agent a
            where a.status = com.getit.agent.AgentStatus.ACTIVE
              and a.expiresAt <= :now
            order by a.expiresAt asc
            """)
    List<Long> findExpiredIds(@Param("now") Instant now, Limit limit);
}
