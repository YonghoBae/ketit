package com.getit.settlement;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.domain.Limit;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 정산 이체를 집어 가는 스케줄러. 정본은 order-api.md §6.2와 {@code ESCROW-STATE-009}다.
 *
 * <p><b>HTTP로 촉발할 수 있는 경로가 없다.</b> 관리자용 강제 실행 엔드포인트도 만들지 않는다.
 * 만들면 "공연 시작 +24시간 전에 이체시키는" 조작이 존재하게 되고, 그 순간 구매자의 분쟁
 * 창을 사람이 닫을 수 있게 된다.
 *
 * <p>집어 가는 조건은 조회에 있다({@link SettlementRepository#findTransferable}) — 공연 시작
 * +24시간이 지났고 그 주문에 {@code OPEN} 분쟁이 없을 때만이다. <b>구매확정 시점과는 무관하다.</b>
 */
@Component
@ConditionalOnProperty(name = "getit.scheduling.enabled", havingValue = "true", matchIfMissing = true)
public class SettlementScheduler {

    private static final Logger log = LoggerFactory.getLogger(SettlementScheduler.class);

    private static final int BATCH = 50;

    /** 미확정으로 적힌 뒤 이만큼 지난 건부터 대사한다. 늦게 도착하는 응답을 먼저 기다린다. */
    private static final Duration UNKNOWN_GRACE = Duration.ofMinutes(1);

    private final SettlementRepository settlementRepository;
    private final SettlementExecutor executor;

    public SettlementScheduler(
            SettlementRepository settlementRepository, SettlementExecutor executor) {
        this.settlementRepository = settlementRepository;
        this.executor = executor;
    }

    @Scheduled(fixedDelayString = "${getit.scheduling.settlement-interval:PT1M}")
    public void transferDue() {
        List<Settlement> due = settlementRepository.findTransferable(Instant.now(), BATCH);
        for (Settlement settlement : due) {
            try {
                executor.execute(settlement.getId());
            } catch (RuntimeException e) {
                // 한 건이 터져도 나머지를 계속한다. 다음 주기에 다시 집힌다.
                log.warn("정산 이체에 실패했다. settlement={}", settlement.getId(), e);
            }
        }
    }

    @Scheduled(fixedDelayString = "${getit.scheduling.settlement-reconcile-interval:PT1M}")
    public void reconcileUnknown() {
        List<Settlement> targets = settlementRepository.findUnknownBefore(
                Instant.now().minus(UNKNOWN_GRACE), Limit.of(BATCH));
        for (Settlement settlement : targets) {
            try {
                executor.reconcile(settlement.getId());
            } catch (RuntimeException e) {
                log.warn("정산 대사에 실패했다. settlement={}", settlement.getId(), e);
            }
        }
    }
}
