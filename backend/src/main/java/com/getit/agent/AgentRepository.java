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
}
