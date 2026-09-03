package com.getit.order;

import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 자동확정. 정본은 {@code ESCROW-STATE-003}·{@code AP-ORDER-003}과 order-api.md §6.2다.
 *
 * <p><b>HTTP로 촉발할 수 있는 경로가 없다.</b> 관리자용 강제 실행 엔드포인트도 만들지 않는다
 * (order-api.md §6.2) — 만들면 "시한 전에 확정시키는" 조작이 존재하게 되고, 그 순간
 * 구매자의 분쟁 창을 사람이 닫을 수 있게 된다.
 *
 * <p>기준 시각은 {@code performance_session.starts_at + 24h}이며 <b>별도 컬럼이 없다.</b>
 * {@code listing → performance_session}을 조인해 계산한다. 거래방식이나 판매자의 발송 표시
 * 시각은 이 값을 바꾸지 않는다.
 */
@Component
@ConditionalOnProperty(name = "getit.scheduling.enabled", havingValue = "true", matchIfMissing = true)
public class AutoConfirmScheduler {

    private static final Logger log = LoggerFactory.getLogger(AutoConfirmScheduler.class);

    private static final int BATCH = 100;

    private final OrderRepository orderRepository;
    private final AutoConfirmService autoConfirmService;

    public AutoConfirmScheduler(OrderRepository orderRepository, AutoConfirmService autoConfirmService) {
        this.orderRepository = orderRepository;
        this.autoConfirmService = autoConfirmService;
    }

    @Scheduled(fixedDelayString = "${getit.scheduling.auto-confirm-interval:PT1M}")
    public void confirmDueOrders() {
        List<Long> due = orderRepository.findAutoConfirmable(Instant.now(), BATCH);
        for (Long orderId : due) {
            try {
                autoConfirmService.confirm(orderId);
            } catch (RuntimeException e) {
                // 한 건이 터져도 나머지를 계속한다. 다음 주기에 다시 집힌다.
                log.warn("자동확정에 실패했다. order={}", orderId, e);
            }
        }
    }
}
