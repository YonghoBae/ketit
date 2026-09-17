package com.getit.performance;

import java.util.Collection;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

/** 찜 읽기·쓰기({@code PERF-WISH-001}). 유일성은 {@code ux_wish_member}가 지킨다. */
public interface PerformanceWishJpaRepository extends JpaRepository<PerformanceWish, Long> {

    boolean existsByUserIdAndPerformanceId(Long userId, Long performanceId);

    @Transactional
    long deleteByUserIdAndPerformanceId(Long userId, Long performanceId);

    /** 찜한 순서(최근 먼저). 끝난 공연을 거르는 것은 서비스가 한다 — 기간 판정이 규칙이다. */
    List<PerformanceWish> findByUserIdOrderByCreatedAtDescIdDesc(Long userId, Pageable pageable);

    /**
     * 이 회원이 찜한 공연 식별자 전체.
     *
     * <p>목록 화면이 카드마다 찜 여부를 묻지 않게 하려는 것이다. 공연 목록은 공개 읽기라
     * 응답에 회원별 값을 실을 수 없으므로({@code SecurityConfig}), 화면이 이 집합을 한 번
     * 받아 들고 카드에 겹쳐 그린다. 정수 배열이라 수백 개여도 가볍다.
     */
    @Query("SELECT w.performanceId FROM PerformanceWish w WHERE w.userId = :userId ORDER BY w.performanceId ASC")
    List<Long> findAllPerformanceIds(@Param("userId") Long userId);

    /** 이 회원이 찜한 공연만 골라 준다. 목록의 하트 상태를 한 번에 채우는 데 쓴다. */
    @Query("""
            SELECT w.performanceId
            FROM PerformanceWish w
            WHERE w.userId = :userId AND w.performanceId IN :performanceIds
            """)
    List<Long> findWishedPerformanceIds(
            @Param("userId") Long userId, @Param("performanceIds") Collection<Long> performanceIds);
}
