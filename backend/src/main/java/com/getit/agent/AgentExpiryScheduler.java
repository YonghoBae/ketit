package com.getit.agent;

import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.domain.Limit;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 만료시각이 지난 에이전트를 종결한다. 정본은 SEQ-11과 {@code AP-REC-003}이다.
 *
 * <h2>{@code PAYMENT_PENDING}은 건드리지 않는다</h2>
 * 만료 전이는 {@code WHERE status = 'ACTIVE'} 조건부 갱신 하나로 끝난다. 선점이 먼저 성립했으면
 * 영향 행 0을 받고 아무것도 하지 않는다 — 만료시각이 지났더라도 <b>진행 중인 승인은 그대로
 * 확정한다.</b> 이미 카드에 청구된 돈이 있는데 에이전트를 {@code EXPIRED}로 되돌리면 그 돈에
 * 대응하는 주체가 사라진다.
 *
 * <p>반대 순서도 성립한다. 만료가 먼저 갱신에 성공하면 매칭의 조건부 선점이 0행을 받고 후보를
 * 건너뛴다. 두 경로 중 <b>정확히 하나만</b> 1행을 얻는다는 것이 이 설계의 전부이며, 그래서
 * 어느 쪽에도 잠금이 필요 없다.
 */
@Component
@ConditionalOnProperty(name = "getit.scheduling.enabled", havingValue = "true", matchIfMissing = true)
public class AgentExpiryScheduler {

    private static final Logger log = LoggerFactory.getLogger(AgentExpiryScheduler.class);

    private static final Limit BATCH = Limit.of(200);

    private final AgentRepository agentRepository;
    private final AgentExpiryService expiryService;

    public AgentExpiryScheduler(AgentRepository agentRepository, AgentExpiryService expiryService) {
        this.agentRepository = agentRepository;
        this.expiryService = expiryService;
    }

    @Scheduled(fixedDelayString = "${getit.scheduling.expiry-interval:PT1M}")
    public void expireDueAgents() {
        List<Long> due = agentRepository.findExpiredIds(Instant.now(), BATCH);
        for (Long agentId : due) {
            try {
                expiryService.expire(agentId);
            } catch (RuntimeException e) {
                // 한 건이 터져도 나머지를 계속한다. 다음 주기에 다시 집힌다.
                log.warn("만료 처리에 실패했다. agent={}", agentId, e);
            }
        }
    }
}
