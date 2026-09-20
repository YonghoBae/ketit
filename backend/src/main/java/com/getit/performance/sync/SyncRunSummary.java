package com.getit.performance.sync;

import java.util.List;

public record SyncRunSummary(
        int attemptedCount,
        int createdCount,
        int updatedCount,
        int skippedCount,
        boolean budgetExhausted,
        List<SyncFailure> failures) {

    public SyncRunSummary {
        failures = List.copyOf(failures);
    }
}
