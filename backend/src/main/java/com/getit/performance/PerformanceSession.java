package com.getit.performance;

import com.getit.common.jpa.BaseCreatedAtEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 공연 회차. 스키마 정본은 docs/erd/getit-erd.md §3.3이다.
 *
 * <p>회차는 <b>판매자가 매물을 등록할 때</b> 만들어진다. 같은 {@code (performance_id, starts_at)}이
 * 있으면 재사용하며, 회차를 직접 만들거나 지우는 엔드포인트는 존재하지 않는다
 * (performance-catalog-api.md §1.2·§6). 그래서 이 목록은 그 공연의 실제 회차 전부가 아니라
 * <b>누군가 팔아 본 회차</b>만 담는다.
 *
 * <p>{@code performance}를 {@code @ManyToOne}이 아니라 식별자 컬럼으로 들고 있다. 이 영역의
 * 읽기 경로는 회차에서 공연으로 거슬러 올라가지 않고, 연관을 걸면 목록 조회마다 N+1을 관리해야
 * 하기 때문이다. 참조 무결성은 DB 외래키가 강제한다(ERD §4.4).
 */
@Entity
@Table(name = "performance_session")
public class PerformanceSession extends BaseCreatedAtEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id", nullable = false)
    private Long id;

    @Column(name = "performance_id", nullable = false)
    private Long performanceId;

    /** 자동확정 기준({@code starts_at + 24h})과 에이전트 만료 상한의 원본이다. */
    @Column(name = "starts_at", nullable = false)
    private Instant startsAt;

    protected PerformanceSession() {
    }

    public Long getId() {
        return id;
    }

    public Long getPerformanceId() {
        return performanceId;
    }

    public Instant getStartsAt() {
        return startsAt;
    }
}
