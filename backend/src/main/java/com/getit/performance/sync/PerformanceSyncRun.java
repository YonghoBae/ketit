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

    protected PerformanceSyncRun() {
    }

    public static PerformanceSyncRun start(Instant startedAt) {
        PerformanceSyncRun run = new PerformanceSyncRun();
        run.startedAt = startedAt;
        return run;
    }

    public void finish(Instant finishedAt, SyncRunSummary summary) {
        this.finishedAt = finishedAt;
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
}
