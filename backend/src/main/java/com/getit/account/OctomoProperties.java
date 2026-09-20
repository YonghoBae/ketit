package com.getit.account;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.core.env.Environment;
import org.springframework.core.type.AnnotatedTypeMetadata;

/**
 * OCTOMO MO 문자 인증 설정. 계약의 정본은 docs/integrations/octomo-contract.md다.
 *
 * <p>{@code apiKey}가 비어 있으면 {@link OctomoConfig}가 {@link OctomoClient} 빈을 만들지 않고
 * 휴대전화 인증 경로가 503을 낸다. <b>솔라피처럼 조용히 물러나는 대체 구현을 두지 않는다</b> —
 * 알림에서는 물러나는 것이 옳지만 인증에서 물러나는 스텁은 아무나 통과시키는 것과 같다.
 *
 * @param apiKey        발급받은 API 키. 어떤 응답·로그에도 원문이 나가지 않는다
 * @param baseUrl       제공자 기본 URL
 * @param withinMinutes 조회 창(분). 코드 TTL 5분보다 넉넉해야 경계에서 문자를 놓치지 않는다
 */
@ConfigurationProperties(prefix = "getit.octomo")
public record OctomoProperties(String apiKey, String baseUrl, int withinMinutes) {

    /**
     * 키가 채워졌는지. {@link Configured}가 이 메서드를 그대로 호출하므로 판정 정의가
     * 하나뿐이다 — {@code @ConditionalOnProperty}는 빈 문자열도 "설정됨"으로 세기 때문에
     * 쓰지 않는다({@code WebPushProperties}가 그 사고를 겪은 선례다).
     */
    public boolean isConfigured() {
        return apiKey != null && !apiKey.isBlank();
    }

    /** 레코드 기본 {@code toString()}은 키를 그대로 찍는다. 우연히 로깅되는 날에도 막는다. */
    @Override
    public String toString() {
        return "OctomoProperties[apiKey=%s, baseUrl=%s, withinMinutes=%d]"
                .formatted(apiKey == null || apiKey.isBlank() ? apiKey : "***", baseUrl, withinMinutes);
    }

    /** {@link OctomoConfig}의 빈 조건. 판정 로직을 여기 다시 쓰지 않는다. */
    static class Configured implements Condition {
        @Override
        public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
            Environment env = context.getEnvironment();
            return new OctomoProperties(
                    env.getProperty("getit.octomo.api-key"), null, 0).isConfigured();
        }
    }
}
