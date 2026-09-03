package com.getit.performance.sync;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class PerformanceSyncService {

    private static final Logger log = LoggerFactory.getLogger(PerformanceSyncService.class);

    private final KopisClient kopisClient;
    private final KopisProperties properties;
    private final PerformanceUpsertService upsertService;
    private final PerformanceSyncRunStore runStore;

    public PerformanceSyncService(
            KopisClient kopisClient,
            KopisProperties properties,
            PerformanceUpsertService upsertService,
            PerformanceSyncRunStore runStore) {
        this.kopisClient = kopisClient;
        this.properties = properties;
        this.upsertService = upsertService;
        this.runStore = runStore;
    }

    public SyncRunSummary synchronize(LocalDate runDate) {
        properties.validate();
        Instant resumeBoundary = runStore.resumeBoundary();
        Instant startedAt = Instant.now();
        long runId = runStore.start(startedAt);
        MutableSummary summary = new MutableSummary();
        CallBudget budget = new CallBudget(properties.getDailyCallBudget());
        Map<String, Optional<Integer>> seatScaleCache = new HashMap<>();

        try {
            loadPages(runDate, startedAt, resumeBoundary, budget, seatScaleCache, summary);
        } catch (RuntimeException e) {
            log.error("KOPIS 주간 적재 실행이 중단됐다. runId={}", runId, e);
        } finally {
            SyncRunSummary completed = summary.snapshot();
            runStore.finish(runId, Instant.now(), completed);
        }
        return summary.snapshot();
    }

    private void loadPages(
            LocalDate runDate,
            Instant syncedAt,
            Instant resumeBoundary,
            CallBudget budget,
            Map<String, Optional<Integer>> seatScaleCache,
            MutableSummary summary) {
        LocalDate endsOn = runDate.plusDays(properties.getLookaheadDays());
        int page = 1;

        while (true) {
            if (!budget.consume()) {
                summary.budgetExhausted = true;
                return;
            }

            KopisClient.Page result;
            try {
                result = kopisClient.getPerformances(
                        runDate, endsOn, page, properties.getPageSize());
            } catch (KopisException e) {
                log.warn("KOPIS 공연 목록 조회에 실패했다. page={}, reason={}", page, e.getReason());
                return;
            }

            for (String kopisId : result.kopisIds()) {
                if (resumeBoundary != null
                        && upsertService.wasSyncedSince(kopisId, resumeBoundary)) {
                    continue;
                }
                // 공연 상세와 공연시설 상세를 모두 읽을 수 있을 때만 한 항목을 시작한다.
                if (budget.remaining() < 2) {
                    summary.budgetExhausted = true;
                    return;
                }
                loadOne(kopisId, syncedAt, budget, seatScaleCache, summary);
            }

            if (!result.hasNext()) {
                return;
            }
            page++;
        }
    }

    private void loadOne(
            String kopisId,
            Instant syncedAt,
            CallBudget budget,
            Map<String, Optional<Integer>> seatScaleCache,
            MutableSummary summary) {
        summary.attemptedCount++;
        try {
            budget.consumeRequired();
            KopisClient.Detail detail = kopisClient.getPerformance(kopisId);

            Integer seatScale = null;
            if (detail.facilityId() != null && !detail.facilityId().isBlank()) {
                Optional<Integer> cached = seatScaleCache.get(detail.facilityId());
                if (cached == null) {
                    budget.consumeRequired();
                    cached = Optional.ofNullable(kopisClient.getSeatScale(detail.facilityId()));
                    seatScaleCache.put(detail.facilityId(), cached);
                }
                seatScale = cached.orElse(null);
            }

            PerformanceUpsertService.Outcome outcome = upsertService.upsert(detail, seatScale, syncedAt);
            if (outcome == PerformanceUpsertService.Outcome.CREATED) {
                summary.createdCount++;
            } else {
                summary.updatedCount++;
            }
        } catch (KopisException e) {
            summary.skip(kopisId, e.getReason());
        } catch (RuntimeException e) {
            summary.skip(kopisId, SyncFailureReason.PERSIST_FAILED);
            log.warn("공연 한 건 적재에 실패했다. kopisId={}", kopisId, e);
        }
    }

    private static final class CallBudget {
        private final int limit;
        private int used;

        private CallBudget(int limit) {
            this.limit = limit;
        }

        private boolean consume() {
            if (used >= limit) {
                return false;
            }
            used++;
            return true;
        }

        private void consumeRequired() {
            if (!consume()) {
                throw new IllegalStateException("예약된 KOPIS 호출 예산이 부족합니다.");
            }
        }

        private int remaining() {
            return limit - used;
        }
    }

    private static final class MutableSummary {
        private int attemptedCount;
        private int createdCount;
        private int updatedCount;
        private int skippedCount;
        private boolean budgetExhausted;
        private final List<SyncFailure> failures = new ArrayList<>();

        private void skip(String kopisId, SyncFailureReason reason) {
            skippedCount++;
            failures.add(new SyncFailure(kopisId, reason));
        }

        private SyncRunSummary snapshot() {
            return new SyncRunSummary(
                    attemptedCount,
                    createdCount,
                    updatedCount,
                    skippedCount,
                    budgetExhausted,
                    failures);
        }
    }
}
