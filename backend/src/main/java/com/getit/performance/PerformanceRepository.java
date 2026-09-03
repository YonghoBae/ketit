package com.getit.performance;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * {@code performance} 저장소.
 *
 * <p>사용자 요청 경로에서는 읽기만 한다. 쓰기는 KOPIS 주간 적재 배치가 소유한다
 * ({@code PERF-BATCH-001}).
 */
public interface PerformanceRepository extends JpaRepository<Performance, Long> {

    Optional<Performance> findByKopisId(String kopisId);

    boolean existsByKopisIdAndLastSyncedAtGreaterThanEqual(String kopisId, Instant boundary);

    @Query("""
            SELECT p
            FROM Performance p
            WHERE (:q IS NULL OR LOWER(p.title) LIKE LOWER(CONCAT('%', :q, '%')))
              AND (:genre IS NULL OR p.genre = :genre)
              AND (:startsFrom IS NULL OR p.endsOn >= :startsFrom)
              AND (:startsTo IS NULL OR p.startsOn <= :startsTo)
              AND (
                    :cursorStartsOn IS NULL
                    OR p.startsOn > :cursorStartsOn
                    OR (p.startsOn = :cursorStartsOn AND p.id > :cursorId)
              )
            ORDER BY p.startsOn ASC, p.id ASC
            """)
    List<Performance> search(
            @Param("q") String q,
            @Param("genre") String genre,
            @Param("startsFrom") LocalDate startsFrom,
            @Param("startsTo") LocalDate startsTo,
            @Param("cursorStartsOn") LocalDate cursorStartsOn,
            @Param("cursorId") Long cursorId,
            Pageable pageable);
}
