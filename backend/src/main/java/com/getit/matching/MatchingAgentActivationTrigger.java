package com.getit.matching;

import com.getit.agent.AgentActivationTrigger;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * 에이전트 활성화 트리거의 실제 구현. 등록·수정·연장 커밋 직후 기존 매물을 훑는다
 * ({@code AP-MATCH-001}, SEQ-01).
 *
 * <p>이 빈이 생기면서 {@code NoOpAgentActivationTrigger}가
 * {@code @ConditionalOnMissingBean}으로 자동으로 물러난다 — {@code S15P21B105-43}에 남겨 둔
 * "등록 응답이 항상 ACTIVE다"라는 한계가 여기서 닫힌다.
 *
 * <p><b>예외를 밖으로 내보내지 않는다.</b> 이 트리거는 에이전트 등록 트랜잭션이 커밋된
 * <i>뒤에</i> 불린다. 여기서 던지면 이미 커밋된 등록은 그대로인데 사용자에게는 500이 가고,
 * 사용자는 등록이 실패했다고 믿고 다시 등록한다. 매칭이 실패하면 그냥 매칭이 안 된 것이며,
 * 복구 스캔이 다시 집는다.
 */
@Service
public class MatchingAgentActivationTrigger implements AgentActivationTrigger {

    private static final Logger log = LoggerFactory.getLogger(MatchingAgentActivationTrigger.class);

    private final ListingMatchingService matchingService;

    public MatchingAgentActivationTrigger(ListingMatchingService matchingService) {
        this.matchingService = matchingService;
    }

    @Override
    public void activate(Long agentId) {
        try {
            matchingService.matchForAgent(agentId);
        } catch (RuntimeException e) {
            log.warn("에이전트 활성화 매칭이 실패했다. 복구 스캔이 다시 시도한다. agent={}", agentId, e);
        }
    }
}
