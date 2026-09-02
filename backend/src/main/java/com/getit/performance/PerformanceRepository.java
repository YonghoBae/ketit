package com.getit.performance;

import org.springframework.data.jpa.repository.JpaRepository;

/**
 * {@code performance} 저장소.
 *
 * <p>사용자 요청 경로에서는 읽기만 한다. 쓰기는 KOPIS 주간 적재 배치가 소유한다
 * ({@code PERF-BATCH-001}).
 */
public interface PerformanceRepository extends JpaRepository<Performance, Long> {
}
