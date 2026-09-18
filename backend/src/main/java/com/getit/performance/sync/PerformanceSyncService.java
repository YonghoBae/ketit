package com.getit.performance.sync;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class PerformanceSyncService {

    private static final Logger log = LoggerFactory.getLogger(PerformanceSyncService.class);

    /**
     * 호출이 이만큼 연속으로 실패하면 실행을 멈춘다.
     *
     * <p>KOPIS는 짧은 시간에 호출이 몰리면 이후 요청을 전부 400으로 끊는다(2026-09-18 실측:
     * 0.125초 간격 250회 중 71번째부터 179회 연속 400). 한 번 막히면 남은 항목도 전부
     * 실패하므로 계속 두드릴 이유가 없다. 실패로 기록을 채우는 대신 중단하고 다음 실행이
     * 이어받는다 — 이미 적재한 공연은 건너뛰므로(PERF-BATCH-010) 다시 읽지 않는다.
     */
    private static final int CONSECUTIVE_CALL_FAILURE_LIMIT = 10;

    /** 목록 페이지가 이만큼 연속으로 실패하면 KOPIS가 막힌 것으로 보고 중단한다. */
    private static final int CONSECUTIVE_PAGE_FAILURE_LIMIT = 3;

    private final KopisClient kopisClient;
    private final KopisProperties properties;
    private final PerformanceUpsertService upsertService;
    /** `performance_sync_run.aborted_reason`의 컬럼 길이다(ERD §3.21). */
    private static final int MAX_ABORTED_REASON = 500;

    /** 쿼리 문자열에 실리는 자격 증명 이름들. 값만 가리고 이름은 남긴다 — 어디서 났는지는 봐야 한다. */
    private static final java.util.regex.Pattern CREDENTIAL =
            java.util.regex.Pattern.compile("(?i)\\b(service|serviceKey|apiKey|key|token|secret)=[^&\\s]+");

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
        Instant startedAt = Instant.now();
        long runId = runStore.start(startedAt);
        MutableSummary summary = new MutableSummary();
        CallBudget budget = new CallBudget(properties.getDailyCallBudget());
        Map<String, Optional<Integer>> seatScaleCache = new HashMap<>();

        String abortedReason = null;
        try {
            loadPages(runDate, startedAt, budget, seatScaleCache, summary);
            refreshKnown(runDate, startedAt, budget, seatScaleCache, summary);
        } catch (RuntimeException e) {
            log.error("KOPIS 적재 실행이 중단됐다. runId={}", runId, e);
            abortedReason = abortedReason(e);
        } finally {
            SyncRunSummary completed = summary.snapshot();
            runStore.finish(runId, Instant.now(), completed, abortedReason);
        }
        return summary.snapshot();
    }

    /**
     * 실행 기록에 남길 중단 사유({@code PERF-BATCH-006}).
     *
     * <p>예전에는 예외를 로그에만 쓰고 요약(전부 0)을 그대로 저장했다. 그래서 관리자 화면에서
     * 중단된 실행이 <b>아무 일도 없었던 정상 실행과 구분되지 않았다</b> — S15P21B105-134에서
     * 이 때문에 원인 파악이 한 단계 늦었다.
     *
     * <p>담는 것은 예외 종류와 요약 메시지뿐이다. 스택 트레이스와 KOPIS 응답 원문은 로그에
     * 남긴다. 이 값은 관리자 화면에 실리고, 그 화면은 진단 도구가 아니라 상태 확인용이다.
     */
    /**
     * 예외 사슬 맨 끝의 메시지. RestClientException은 "KOPIS 호출에 실패했습니다"까지만
     * 말하고 진짜 이유(상태 코드, Connection refused 같은 것)는 원인 쪽에 들어 있다.
     */
    private static String rootCause(Throwable e) {
        Throwable current = e;
        while (current.getCause() != null && current.getCause() != current) {
            current = current.getCause();
        }
        return mask(current.getClass().getSimpleName()
                + (current.getMessage() == null ? "" : ": " + current.getMessage()));
    }

    private static String abortedReason(RuntimeException e) {
        String message = e.getMessage() == null ? "" : mask(e.getMessage());
        String reason = e.getClass().getSimpleName() + (message.isBlank() ? "" : ": " + message);
        return reason.length() <= MAX_ABORTED_REASON ? reason : reason.substring(0, MAX_ABORTED_REASON);
    }

    /**
     * 사유 문자열에서 자격 증명을 가린다.
     *
     * <p>KOPIS 호출 예외 메시지에는 요청 URL이 들어갈 수 있고 그 URL에는 서비스 키가 붙는다.
     * 키가 관리자 화면과 DB에 그대로 적히면 그 자체가 유출이다.
     */
    private static String mask(String message) {
        return CREDENTIAL.matcher(message).replaceAll("$1=***");
    }

    private void loadPages(
            LocalDate runDate,
            Instant syncedAt,
            CallBudget budget,
            Map<String, Optional<Integer>> seatScaleCache,
            MutableSummary summary) {
        LocalDate endsOn = runDate.plusDays(properties.getLookaheadDays());
        int page = 1;
        int pageFailures = 0;

        while (true) {
            if (!budget.consume()) {
                summary.budgetExhausted = true;
                return;
            }

            KopisClient.Page result;
            try {
                result = kopisClient.getPerformances(
                        runDate, endsOn, page, properties.getPageSize());
                pageFailures = 0;
            } catch (KopisException e) {
                // 한 페이지가 실패해도 실행 전체를 끝내지 않는다. KOPIS는 간헐적으로 400을
                // 돌려준다(2026-09-18 실측: 1초 간격 40회 중 4회). 한 번에 멈추면 27페이지
                // 중 한 번만 흔들려도 그 뒤가 통째로 빠진다. 실제로 그렇게 끝난 실행이 있다 —
                // page=3에서 종료돼 391건만 처리했다.
                //
                // 빠진 페이지의 공연은 다음 실행이 가져온다. 이미 적재한 공연은 건너뛰므로
                // (PERF-BATCH-010) 다시 읽는 비용도 없다. 연속으로 실패하면 그때는 KOPIS가
                // 막힌 것이므로 중단한다.
                pageFailures++;
                log.warn("KOPIS 공연 목록 조회에 실패했다. page={}, 연속실패={}, reason={}, cause={}",
                        page, pageFailures, e.getReason(), rootCause(e));
                if (pageFailures >= CONSECUTIVE_PAGE_FAILURE_LIMIT) {
                    throw new IllegalStateException(
                            "KOPIS 목록 조회가 연속 " + CONSECUTIVE_PAGE_FAILURE_LIMIT
                            + "회 실패해 실행을 중단했습니다.");
                }
                page++;
                continue;
            }

            // 이미 카탈로그에 있는 공연은 상세를 읽지 않는다(PERF-BATCH-010). 발견 패스는
            // 신규만 맡고, 기존 공연의 값 갱신은 별도 패스가 맡는다(PERF-BATCH-011).
            //
            // 예산이 소진돼 중간에 멈춰도 여기서 이어받기가 된다. 직전 실행이 적재한 공연은
            // 행이 생겼으므로 다음 실행이 그냥 건너뛴다 — 실행 기록의 시각을 경계로 삼던
            // 장치는 이 검사와 같은 일을 두 번 하는 것이어서 걷어냈다.
            Set<String> known = upsertService.knownKopisIds(result.kopisIds());

            for (String kopisId : result.kopisIds()) {
                if (known.contains(kopisId)) {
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

    /**
     * 갱신 패스({@code PERF-BATCH-011}). 발견 패스가 신규만 읽으므로 기존 공연의 공연기간·
     * 가격이 바뀌어도 이 패스가 없으면 영원히 반영되지 않는다.
     *
     * <p>발견 패스가 쓰고 남은 예산 안에서만 돈다. 발견이 예산을 다 썼으면 이번 실행에서는
     * 갱신을 건너뛰고 다음 실행이 맡는다 — 신규 적재가 갱신보다 급하다.
     */
    private void refreshKnown(
            LocalDate runDate,
            Instant syncedAt,
            CallBudget budget,
            Map<String, Optional<Integer>> seatScaleCache,
            MutableSummary summary) {
        int limit = properties.getRefreshLimit();
        if (limit <= 0 || budget.remaining() < 2) {
            return;
        }

        LocalDate horizon = runDate.plusDays(properties.getRefreshHorizonDays());
        List<String> targets = upsertService.refreshTargets(runDate, horizon, limit);

        for (String kopisId : targets) {
            // 상세와 공연시설을 모두 읽을 수 있을 때만 한 항목을 시작한다. 발견 패스와 같은 규칙이다.
            if (budget.remaining() < 2) {
                summary.budgetExhausted = true;
                return;
            }
            loadOne(kopisId, syncedAt, budget, seatScaleCache, summary);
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
            summary.consecutiveCallFailures = 0;
            if (outcome == PerformanceUpsertService.Outcome.CREATED) {
                summary.createdCount++;
            } else {
                summary.updatedCount++;
            }
        } catch (KopisException e) {
            summary.skip(kopisId, e.getReason());
            // 실행 기록에는 사유 코드만 남는다. KOPIS_CALL_FAILED는 4xx·5xx·연결 실패를 한
            // 값으로 뭉치므로 그것만으로는 원인을 가릴 수 없다. 실제로 하룻밤 300건이 전부
            // 이 사유로 실패했는데 로그가 없어 원인을 읽지 못했다.
            log.warn("공연 한 건을 건너뛴다. kopisId={}, reason={}, cause={}",
                    kopisId, e.getReason(), rootCause(e));
            if (e.getReason() == SyncFailureReason.KOPIS_CALL_FAILED) {
                summary.consecutiveCallFailures++;
                if (summary.consecutiveCallFailures >= CONSECUTIVE_CALL_FAILURE_LIMIT) {
                    throw new IllegalStateException(
                            "KOPIS 호출이 연속 " + CONSECUTIVE_CALL_FAILURE_LIMIT
                            + "회 실패해 실행을 중단했습니다. 호출 속도 제한일 수 있습니다.");
                }
            }
            return;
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
        private int consecutiveCallFailures;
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
