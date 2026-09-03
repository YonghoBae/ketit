package com.getit.performance.sync;

import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** 실행 기록은 공연별 적재 트랜잭션과 독립적으로 반드시 커밋한다. */
@Service
public class PerformanceSyncRunStore {

    private final PerformanceSyncRunRepository repository;

    public PerformanceSyncRunStore(PerformanceSyncRunRepository repository) {
        this.repository = repository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public long start(Instant startedAt) {
        return repository.save(PerformanceSyncRun.start(startedAt)).getId();
    }

    /** 연속된 예산 소진 실행 중 가장 처음 시작한 시각을 반환한다. */
    @Transactional(readOnly = true)
    public Instant resumeBoundary() {
        List<PerformanceSyncRun> runs = repository.findAllByOrderByStartedAtDescIdDesc();
        if (runs.isEmpty() || !runs.getFirst().isBudgetExhausted()) {
            return null;
        }

        Instant boundary = null;
        for (PerformanceSyncRun run : runs) {
            if (!run.isBudgetExhausted()) {
                break;
            }
            boundary = run.getStartedAt();
        }
        return boundary;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void finish(long runId, Instant finishedAt, SyncRunSummary summary) {
        PerformanceSyncRun run = repository.findById(runId)
                .orElseThrow(() -> new IllegalStateException("동기화 실행 기록을 찾을 수 없습니다."));
        run.finish(finishedAt, summary);
    }
}
