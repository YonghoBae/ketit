package com.getit.performance.sync;

import com.getit.common.jpa.BaseCreatedAtEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.List;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "performance_sync_run")
public class PerformanceSyncRun extends BaseCreatedAtEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "finished_at")
    private Instant finishedAt;

    @Column(name = "attempted_count", nullable = false)
    private int attemptedCount;

    @Column(name = "created_count", nullable = false)
    private int createdCount;

    @Column(name = "updated_count", nullable = false)
    private int updatedCount;

    @Column(name = "skipped_count", nullable = false)
    private int skippedCount;

    @Column(name = "budget_exhausted", nullable = false)
    private boolean budgetExhausted;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "failures", nullable = false, columnDefinition = "json")
    private List<SyncFailure> failures = List.of();

    /**
     * 실행 자체가 중단된 사유({@code PERF-BATCH-006}). 정상 종료면 {@code null}이다.
     *
     * <p>스택 트레이스와 KOPIS 응답 원문은 담지 않는다 — 이 값은 관리자 화면에 실리고,
     * 그 화면은 진단 도구가 아니라 상태 확인용이다.
     */
    @Column(name = "aborted_reason", length = 500)
    private String abortedReason;

    protected PerformanceSyncRun() {
    }

    public static PerformanceSyncRun start(Instant startedAt) {
        PerformanceSyncRun run = new PerformanceSyncRun();
        run.startedAt = startedAt;
        return run;
    }

    public void finish(Instant finishedAt, SyncRunSummary summary, String abortedReason) {
        this.finishedAt = finishedAt;
        this.abortedReason = abortedReason;
        this.attemptedCount = summary.attemptedCount();
        this.createdCount = summary.createdCount();
        this.updatedCount = summary.updatedCount();
        this.skippedCount = summary.skippedCount();
        this.budgetExhausted = summary.budgetExhausted();
        this.failures = List.copyOf(summary.failures());
    }

    public Long getId() {
        return id;
    }

    public Instant getStartedAt() {
        return startedAt;
    }

    public Instant getFinishedAt() {
        return finishedAt;
    }

    public int getAttemptedCount() {
        return attemptedCount;
    }

    public int getCreatedCount() {
        return createdCount;
    }

    public int getUpdatedCount() {
        return updatedCount;
    }

    public int getSkippedCount() {
        return skippedCount;
    }

    public boolean isBudgetExhausted() {
        return budgetExhausted;
    }

    public List<SyncFailure> getFailures() {
        return List.copyOf(failures);
    }

    public String getAbortedReason() {
        return abortedReason;
    }
}
