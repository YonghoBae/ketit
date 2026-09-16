package com.getit.performance;

import org.springframework.data.jpa.repository.JpaRepository;

/** 조회 기록 저장. 읽기(중복 판정·순위)는 {@link PerformanceViewRepository}가 SQL로 한다. */
public interface PerformanceViewJpaRepository extends JpaRepository<PerformanceView, Long> {
}
