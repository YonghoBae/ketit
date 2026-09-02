package com.getit.performance;

import org.springframework.data.jpa.repository.JpaRepository;

/**
 * {@code performance_session} 저장소.
 */
public interface PerformanceSessionRepository extends JpaRepository<PerformanceSession, Long> {

    /** 그 공연에 대해 생성된 회차 수. 아무도 그 공연을 판 적이 없으면 0이다. */
    long countByPerformanceId(Long performanceId);
}
