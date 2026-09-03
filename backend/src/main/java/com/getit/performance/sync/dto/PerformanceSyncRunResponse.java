package com.getit.performance.sync.dto;

import com.getit.common.time.Kst;
import com.getit.performance.sync.PerformanceSyncRun;
import com.getit.performance.sync.SyncFailure;
import java.time.OffsetDateTime;
import java.util.List;

public record PerformanceSyncRunResponse(
        long id,
        OffsetDateTime startedAt,
        OffsetDateTime finishedAt,
        int attemptedCount,
        int createdCount,
        int updatedCount,
        int skippedCount,
        boolean budgetExhausted,
        List<SyncFailure> failures) {

    public static PerformanceSyncRunResponse from(PerformanceSyncRun run) {
        return new PerformanceSyncRunResponse(
                run.getId(),
                Kst.at(run.getStartedAt()),
                Kst.at(run.getFinishedAt()),
                run.getAttemptedCount(),
                run.getCreatedCount(),
                run.getUpdatedCount(),
                run.getSkippedCount(),
                run.isBudgetExhausted(),
                run.getFailures());
    }
}
