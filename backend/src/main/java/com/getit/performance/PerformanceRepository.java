package com.getit.performance;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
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

    /**
     * 주어진 식별자 중 이미 카탈로그에 있는 것만 돌려준다({@code PERF-BATCH-010}).
     *
     * <p>목록 한 페이지(100건)를 질의 한 번으로 거르려고 IN을 쓴다. 식별자마다 존재 확인을
     * 하면 페이지당 100번을 묻게 된다.
     */
    @Query("SELECT p.kopisId FROM Performance p WHERE p.kopisId IN :kopisIds")
    List<String> findKnownKopisIds(@Param("kopisIds") Collection<String> kopisIds);

    /**
     * 갱신 패스가 다시 읽을 공연을 오래된 것부터 돌려준다({@code PERF-BATCH-011}).
     *
     * <p>종료된 공연은 값이 바뀌어도 쓸모가 없고, 지평 밖에서 시작하는 공연은 아직 급하지
     * 않다. 둘 다 호출 예산을 쓰지 않는다. 동률일 때 순서가 흔들리면 같은 공연만 반복해서
     * 읽힐 수 있으므로 식별자로 한 번 더 정렬한다.
     */
    @Query("""
            SELECT p.kopisId
            FROM Performance p
            WHERE p.endsOn >= :runDate
              AND p.startsOn <= :horizon
            ORDER BY p.lastSyncedAt ASC, p.id ASC
            """)
    List<String> findRefreshTargets(
            @Param("runDate") LocalDate runDate,
            @Param("horizon") LocalDate horizon,
            Pageable pageable);

    /**
     * PERF-BROWSE-001의 {@code hasAvailableListings}는 페이지를 채우기 전에 걸러야 하므로
     * SQL에 들어간다. 조회한 페이지에서 사후 필터링하면 20건을 요청하고 3건을 받는다.
     *
     * <p>EXISTS 안의 술어는 {@code SRCH-FLT-006}이고 그 정본 표현은
     * {@code SearchRepository.AVAILABLE}이다. 여기는 JPQL이라 그 상수를 끼워 넣을 수 없어
     * 같은 규칙을 JPQL로 옮겨 적었다 — 한쪽만 고치면 공연 카드에 보이는 건수와 실제 매물 목록이
     * 어긋난다. {@code PerformanceListingBrowseIntegrationTest}가 두 경로의 일치를 지킨다.
     */
    @Query("""
            SELECT p
            FROM Performance p
            WHERE (:q IS NULL OR LOWER(p.title) LIKE LOWER(CONCAT('%', :q, '%')))
              AND (:genre IS NULL OR p.genre = :genre)
              AND (:startsFrom IS NULL OR p.endsOn >= :startsFrom)
              AND (:startsTo IS NULL OR p.startsOn <= :startsTo)
              AND (:hasAvailableListings = FALSE OR EXISTS (
                    SELECT 1
                    FROM Listing l, PerformanceSession s
                    WHERE l.sessionId = s.id
                      AND s.performanceId = p.id
                      AND l.status = 'AVAILABLE'
                      AND l.deletedAt IS NULL
              ))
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
            @Param("hasAvailableListings") boolean hasAvailableListings,
            @Param("cursorStartsOn") LocalDate cursorStartsOn,
            @Param("cursorId") Long cursorId,
            Pageable pageable);
}
