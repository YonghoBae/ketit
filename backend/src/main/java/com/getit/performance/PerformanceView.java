package com.getit.performance;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 공연 상세 조회 기록({@code PERF-VIEW-001}). 인기 목록의 유일한 근거다.
 *
 * <p>회원·공연·시각만 갖는다({@code PERF-VIEW-003}). IP·기기·유입 경로를 남기지 않는다 —
 * 인기 순위가 필요로 하지 않고, 남기면 목적이 늘어난다.
 */
@Entity
@Table(name = "performance_view")
public class PerformanceView {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "performance_id", nullable = false)
    private Long performanceId;

    @Column(name = "viewed_at", nullable = false)
    private Instant viewedAt;

    protected PerformanceView() {
    }

    PerformanceView(Long userId, Long performanceId, Instant viewedAt) {
        this.userId = userId;
        this.performanceId = performanceId;
        this.viewedAt = viewedAt;
    }

    public Long getId() {
        return id;
    }
}
