package com.getit.performance;

import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * {@code performance_session} 저장소.
 */
public interface PerformanceSessionRepository extends JpaRepository<PerformanceSession, Long> {

    /** 그 공연에 대해 생성된 회차 수. 아무도 그 공연을 판 적이 없으면 0이다. */
    long countByPerformanceId(Long performanceId);

    @Query("""
            SELECT s
            FROM PerformanceSession s
            WHERE s.performanceId = :performanceId
              AND (:upcomingFrom IS NULL OR s.startsAt > :upcomingFrom)
              AND (
                    :cursorStartsAt IS NULL
                    OR s.startsAt > :cursorStartsAt
                    OR (s.startsAt = :cursorStartsAt AND s.id > :cursorId)
              )
            ORDER BY s.startsAt ASC, s.id ASC
            """)
    List<PerformanceSession> findSessions(
            @Param("performanceId") Long performanceId,
            @Param("upcomingFrom") Instant upcomingFrom,
            @Param("cursorStartsAt") Instant cursorStartsAt,
            @Param("cursorId") Long cursorId,
            Pageable pageable);
}
