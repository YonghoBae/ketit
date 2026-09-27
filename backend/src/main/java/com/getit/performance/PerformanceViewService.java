package com.getit.performance;

import com.getit.common.error.ApiException;
import com.getit.common.error.FieldErrorItem;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 공연 조회 기록과 인기 목록. 규칙의 정본은 `PERF-VIEW-001`·`002`·`003`이다.
 *
 * <p>값이 두 개뿐이다 — 중복을 무시하는 창(한 시간)과 순위를 세는 창(24시간). 시간 감쇠·
 * 전환율·급상승 가중치는 두지 않는다. 데이터가 몇 건인 상태에서 가중치를 정하면 근거 없는
 * 숫자가 규범이 되기 때문이다(`PERF-VIEW-002`).
 */
@Service
public class PerformanceViewService {

    /** 같은 회원이 같은 공연을 다시 봐도 이 시간 안이면 세지 않는다(`PERF-VIEW-001`). */
    private static final Duration DEDUP_WINDOW = Duration.ofHours(1);

    /** 순위를 세는 창(`PERF-VIEW-002`). 응답이 이 값을 직접 알려준다. */
    static final Duration RANKING_WINDOW = Duration.ofHours(24);

    static final int MAX_LIMIT = 20;

    private final PerformanceRepository performances;
    private final PerformanceViewJpaRepository views;
    private final PerformanceViewRepository ranking;

    public PerformanceViewService(PerformanceRepository performances, PerformanceViewJpaRepository views,
            PerformanceViewRepository ranking) {
        this.performances = performances;
        this.views = views;
        this.ranking = ranking;
    }

    /**
     * 조회를 기록한다. 한 시간 창 안의 중복이면 조회 행은 쓰지 않는다.
     *
     * <p>중복 여부를 돌려주지 않는다 — 호출자가 그 사실로 할 일이 없고, 알려 주면 창 길이를
     * 재는 데 쓸 수 있다(`performance-catalog-api.md`).
     *
     * <p>최근 본 목록에서 지운 공연이면 그 표시를 <b>중복 판정보다 먼저</b> 지운다
     * (`PERF-VIEW-008`). 지운 직후 다시 봐도 한 시간 창 안이면 조회 행이 생기지 않으므로,
     * 조회 시각으로 판정하면 다시 본 공연이 목록에 돌아오지 않는다.
     */
    @Transactional
    public void record(long userId, long performanceId, Instant now) {
        if (!performances.existsById(performanceId)) {
            throw PerformanceErrors.performanceNotFound();
        }
        ranking.unhide(userId, performanceId);
        if (ranking.viewedSince(userId, performanceId, now.minus(DEDUP_WINDOW))) {
            return;
        }
        views.save(new PerformanceView(userId, performanceId, now));
    }

    /**
     * 최근 24시간 조회가 많은 공연. 거래 가능한 매물이 있는 공연만 담는다.
     * {@code genre}가 {@code null}이면 전체를 대상으로 순위를 매긴다(`PERF-VIEW-005`).
     */
    @Transactional(readOnly = true)
    public List<PerformanceViewRepository.PopularRow> popular(int limit, String genre, Instant now) {
        if (limit < 1 || limit > MAX_LIMIT) {
            throw ApiException.validation(List.of(new FieldErrorItem(
                    "limit", "RANGE", "조회 개수는 1 이상 " + MAX_LIMIT + " 이하로 입력해 주세요.")));
        }
        return ranking.popular(now.minus(RANKING_WINDOW), now, limit, genre);
    }

    /**
     * 인기 순위에 오른 공연이 있는 장르({@code PERF-VIEW-006}). 순위와 같은 창·같은 자격 조건을 쓴다.
     */
    @Transactional(readOnly = true)
    public List<PerformanceViewRepository.GenreCount> popularGenres(Instant now) {
        return ranking.popularGenres(now.minus(RANKING_WINDOW), now);
    }
}
