package com.getit.agent;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 매칭 엔진이 붙기 전까지 활성화 트리거를 채우는 임시 구현.
 *
 * <p>{@code @ConditionalOnMissingBean}이라 매칭 엔진({@code S15P21B105-44})이 진짜 구현을
 * {@code @Service}로 만들면 자동으로 물러난다. 이 파일을 손으로 지울 필요가 없다.
 *
 * <p>팩터리 메서드 이름을 클래스 이름과 다르게 둔 것은 의도적이다 — 설정 클래스 자신도
 * {@code noOpAgentActivationTrigger}라는 이름의 빈으로 등록되므로 겹치면 부팅이 실패한다.
 *
 * <p>여기서는 {@code contract} 패키지의 스텁들과 달리 <b>예외를 던지지 않고 로그만 남긴다.</b>
 * 매칭이 아직 없다는 것은 "체결 매물 없음"과 관측상 구별되지 않고, 그 경우의 정상 결과가
 * {@code ACTIVE} 유지이기 때문이다. 등록 자체는 매칭 없이도 완결된 기능이다.
 */
@Configuration
public class NoOpAgentActivationTrigger {

    private static final Logger log = LoggerFactory.getLogger(NoOpAgentActivationTrigger.class);

    @Bean
    @ConditionalOnMissingBean(AgentActivationTrigger.class)
    public AgentActivationTrigger agentActivationTrigger() {
        return agentId -> log.debug(
                "매칭 엔진이 아직 없어 에이전트 {} 의 즉시 탐색을 건너뛴다 (S15P21B105-44)", agentId);
    }
}
