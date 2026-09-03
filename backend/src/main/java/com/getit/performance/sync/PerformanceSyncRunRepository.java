package com.getit.performance.sync;

import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PerformanceSyncRunRepository extends JpaRepository<PerformanceSyncRun, Long> {

    List<PerformanceSyncRun> findAllByOrderByStartedAtDescIdDesc();

    @Query("""
            SELECT r
            FROM PerformanceSyncRun r
            WHERE (
                    :cursorStartedAt IS NULL
                    OR r.startedAt < :cursorStartedAt
                    OR (r.startedAt = :cursorStartedAt AND r.id < :cursorId)
            )
            ORDER BY r.startedAt DESC, r.id DESC
            """)
    List<PerformanceSyncRun> findRuns(
            @Param("cursorStartedAt") Instant cursorStartedAt,
            @Param("cursorId") Long cursorId,
            Pageable pageable);
}
