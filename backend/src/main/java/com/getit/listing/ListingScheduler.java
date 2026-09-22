package com.getit.listing;

import com.getit.matching.ListingMatchingService;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 매물 측 내부 트리거 두 개. 정본은 listing-api.md §4와 {@code LIST-DUTCH-004}·{@code LIST-STATE-008}이다.
 *
 * <p>HTTP 경로가 없고 매물마다 스레드·큐를 두지 않는다. 두 동작은 하나의 틱({@code getit.scheduling.listing-interval})을 공유하며
 * 회차 경과 비활성을 먼저 돌린다 — 그래야 같은 틱의 더치 매칭이 이미 지난 회차의 매물을 집지 않는다.
 *
 * <p>건별 처리다. 비활성은 {@link ExpiredListingHider}가 매물마다 자기 트랜잭션을 열고, 매칭은
 * {@link ListingMatchingService#matchForListing}이 선점 트랜잭션을 커밋한 뒤 외부 승인을 부른다.
 * 한 건의 예외는 그 건만 끝내고 나머지를 계속한다 — 놓친 건은 다음 틱이나 복구 스캔이 다시 본다.
 *
 * <p>마지막 실행 시각도 이벤트 큐도 저장하지 않는다({@code LIST-DUTCH-005}). 서버가 꺼진 동안 지난
 * 하락은 되돌려 재생하지 않고 {@code AVAILABLE} 복구 스캔이 현재 계산가로 한 번 매칭한다
 * ({@code LIST-DUTCH-006}).
 */
@Component
@ConditionalOnProperty(name = "getit.scheduling.enabled", havingValue = "true", matchIfMissing = true)
public class ListingScheduler {

    private static final Logger log = LoggerFactory.getLogger(ListingScheduler.class);

    private static final int BATCH = 100;

    private final ListingScheduleRepository repository;
    private final ExpiredListingHider hider;
    private final ListingMatchingService matching;

    public ListingScheduler(
            ListingScheduleRepository repository, ExpiredListingHider hider, ListingMatchingService matching) {
        this.repository = repository;
        this.hider = hider;
        this.matching = matching;
    }

    @Scheduled(fixedDelayString = "${getit.scheduling.listing-interval:PT10S}")
    public void tick() {
        tick(Instant.now());
    }

    void tick(Instant now) {
        for (Long listingId : repository.expired(now, BATCH)) {
            try {
                hider.hide(listingId, now);
            } catch (RuntimeException e) {
                log.warn("회차 경과 매물 비활성에 실패했다. 다음 틱이 다시 본다. listing={}", listingId, e);
            }
        }
        // 한 틱이 다 처리하지 못한 하락은 창이 겹치는 다음 틱이, 그마저 놓치면 복구 스캔이 본다.
        for (Long listingId : repository.recentlyDropped(now, BATCH)) {
            try {
                matching.matchForListing(listingId);
            } catch (RuntimeException e) {
                log.warn("더치 하락 매칭에 실패했다. 복구 스캔이 다시 본다. listing={}", listingId, e);
            }
        }
    }
}
