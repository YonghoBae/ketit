package com.getit.matching;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 아직 팔리지 않은 매물을 주기적으로 다시 매칭한다. 정본은 SEQ-03과 {@code AP-MATCH-001}·
 * {@code AP-MATCH-003}이다.
 *
 * <h2>왜 필요한가</h2>
 * 즉시 트리거만으로는 두 구멍이 남는다.
 * <ul>
 *   <li>더치 매물은 <b>시간이 지나면 가격이 내려간다.</b> 등록 시점엔 아무 에이전트의 상한에도
 *       못 들었더라도 30분 뒤엔 들어온다. 그때 트리거가 되는 사건이 없다.</li>
 *   <li>즉시 트리거가 예외로 끊겼거나 서버가 그 사이에 죽었으면 그 매물은 영영 재시도되지 않는다.</li>
 * </ul>
 *
 * <p>중복 체결 걱정은 없다. 모든 경로가 같은 매물 행 잠금과 같은 조건부 선점을 지나므로,
 * 즉시 트리거와 이 스캔이 동시에 같은 매물을 집어도 하나만 성립한다(SEQ-03·SEQ-09).
 *
 * <p>스캔은 {@code ix_listing_recovery}를 타고 오래된 매물부터 본다({@code AP-MATCH-003}).
 */
@Component
@ConditionalOnProperty(name = "getit.scheduling.enabled", havingValue = "true", matchIfMissing = true)
public class AvailableRecoveryScanner {

    private static final Logger log = LoggerFactory.getLogger(AvailableRecoveryScanner.class);

    /**
     * 방금 등록된 매물은 건너뛴다. 등록 트리거가 이미 같은 일을 하고 있고, 그 트랜잭션이 아직
     * 열려 있으면 여기서 잠금을 기다리며 스캔 전체가 밀린다.
     */
    private static final Duration MIN_AGE = Duration.ofSeconds(30);

    private static final int BATCH = 100;

    private final MatchingRepository matchingRepository;
    private final ListingMatchingService matchingService;

    public AvailableRecoveryScanner(
            MatchingRepository matchingRepository, ListingMatchingService matchingService) {
        this.matchingRepository = matchingRepository;
        this.matchingService = matchingService;
    }

    @Scheduled(fixedDelayString = "${getit.scheduling.recovery-scan-interval:PT1M}")
    public void scan() {
        List<Long> listingIds =
                matchingRepository.findAvailableListingIds(Instant.now().minus(MIN_AGE), BATCH);
        for (Long listingId : listingIds) {
            try {
                matchingService.matchForListing(listingId);
            } catch (RuntimeException e) {
                // 한 매물이 터져도 나머지를 계속한다. 다음 주기에 다시 집힌다.
                log.warn("복구 스캔 매칭에 실패했다. listing={}", listingId, e);
            }
        }
    }
}
