package com.getit.notify;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.core.env.Environment;
import org.springframework.core.type.AnnotatedTypeMetadata;

/**
 * VAPID 설정. 계약의 정본은 docs/integrations/web-push-contract.md다.
 *
 * <p>{@code publicKey}·{@code privateKey}·{@code subject} 중 하나라도 비어 있으면
 * {@link WebPushConfig}가 {@code PushService} 빈을 만들지 않고, 그러면 {@link WebPushChannel}도
 * 등록되지 않는다. 키 없는 환경에서 웹 푸시 대기줄이 쌓이지 않게 하려는 것이며, 솔라피와 같은
 * 방식이다.
 *
 * <p><b>키는 환경마다 다르게 만든다.</b> 같은 키를 쓰면 개발 환경에서 만든 구독이 운영에서도
 * 유효해 알림이 섞인다. 그리고 <b>운영 키는 한 번 정하면 유지한다</b> — 교체하면 기존 구독이
 * 전부 무효가 되어 모든 회원이 다시 권한을 허용해야 한다.
 *
 * @param publicKey  base64url 공개키. 브라우저가 구독을 만들 때 쓰므로 응답으로 나간다
 * @param privateKey base64url 개인키. 서버에서만 관리하고 어떤 응답·로그에도 나가지 않는다
 * @param subject    VAPID 연락 주체. 배포 오리진을 쓴다
 */
@ConfigurationProperties(prefix = "getit.push.vapid")
public record WebPushProperties(String publicKey, String privateKey, String subject) {

    /**
     * 셋 다 채워졌는지. {@link WebPushConfig}의 {@code PushService} 빈 조건({@link Configured})이
     * {@code @ConditionalOnProperty}로 이름 목록을 따로 들고 있지 않고 <b>이 메서드를 그대로
     * 호출한다</b> — 그래서 정의가 하나뿐이다. 예전엔 {@code @ConditionalOnProperty}가 따로
     * "presence"만 봐서, 값을 빈 문자열로 채운 프로퍼티도 "설정됨"으로 세는 바람에 이 메서드와
     * 갈라졌었다({@code subject}를 빈 문자열로 두면 빈은 살아 있는데 공개키 조회는 빈 문자열을
     * 주는 사고). 이 메서드를 고치면 {@link Configured}도 같이 바뀌므로 더는 갈라질 수 없다.
     */
    public boolean isConfigured() {
        return publicKey != null && !publicKey.isBlank()
                && privateKey != null && !privateKey.isBlank()
                && subject != null && !subject.isBlank();
    }

    /**
     * 레코드 기본 {@code toString()}은 {@code privateKey}를 그대로 찍는다. 지금은 아무도 이
     * 객체를 로깅하지 않지만, 계약 문서가 "개인키는 어떤 로그에도 나가지 않는다"고 약속하므로
     * 우연히 로깅되는 날에도 그 약속이 깨지지 않게 여기서 가린다.
     */
    @Override
    public String toString() {
        return "WebPushProperties[publicKey=%s, privateKey=%s, subject=%s]"
                .formatted(publicKey, privateKey == null || privateKey.isBlank() ? privateKey : "***", subject);
    }

    /**
     * {@link WebPushConfig}의 {@code PushService} 빈 조건. {@code Environment}에서 세 프로퍼티
     * 원문을 읽어 {@link WebPushProperties}를 다시 만들고 {@link #isConfigured()}를 그대로 호출한다
     * — 판정 로직을 여기 다시 쓰지 않는다.
     */
    static class Configured implements Condition {
        @Override
        public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
            Environment env = context.getEnvironment();
            WebPushProperties properties = new WebPushProperties(
                    env.getProperty("getit.push.vapid.public-key"),
                    env.getProperty("getit.push.vapid.private-key"),
                    env.getProperty("getit.push.vapid.subject"));
            return properties.isConfigured();
        }
    }
}
