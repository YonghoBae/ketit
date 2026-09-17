package com.getit.performance;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 찜(관심 공연) 한 줄({@code PERF-WISH-001}).
 *
 * <p><b>단위는 공연이다. 매물이 아니다.</b> 매물은 팔리면 사라지므로 매물을 찜하면 목록이
 * 저절로 비고, 메인 목록이 공연 단위인데({@code PERF-BROWSE-001}) 찜만 매물 단위면
 * "메인에 없는 것이 찜에 있다"는 어긋남이 남는다.
 */
@Entity
@Table(name = "performance_wish")
public class PerformanceWish {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "performance_id", nullable = false)
    private Long performanceId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected PerformanceWish() {
    }

    PerformanceWish(Long userId, Long performanceId, Instant createdAt) {
        this.userId = userId;
        this.performanceId = performanceId;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public Long getPerformanceId() {
        return performanceId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
