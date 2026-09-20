package com.getit.notify;

import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Conditional;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

/**
 * 웹 푸시 채널. 정본은 {@code ACC-PUSH-001}·{@code ACC-PUSH-002}와 설계 §5.3~§5.4다.
 *
 * <p><b>구독의 존재가 이 채널의 스위치다</b>({@code ACC-PUSH-003}). 별도 설정 항목이 없다.
 *
 * <p>키가 없는 환경에서는 이 채널이 등록되지 않는다. 그러면 웹 푸시 대기줄 줄이 애초에
 * 만들어지지 않는다.
 *
 * <p><b>조건이 {@code PushService} 빈의 존재가 아니라 {@link WebPushProperties.Configured}인
 * 이유가 있다.</b> 예전엔 {@code @ConditionalOnBean(PushService.class)}였는데, 그 조건은
 * 자동설정 클래스에서만 평가 순서가 보장된다. 컴포넌트 스캔으로 등록되는 평범한
 * {@code @Component}에서는 {@code @Configuration}의 {@code @Bean} 메서드보다 먼저 평가돼서,
 * 아직 등록되지 않은 {@code PushService}를 못 보고 이 채널을 통째로 건너뛰었다. 키를 제대로
 * 채운 환경에서도 웹 푸시가 한 건도 나가지 않고, 대기줄 줄은 "채널 빈이 없다"며 지워졌다.
 * 같은 함정을 {@link com.getit.account.SmsSenderFallbackConfig}가 이미 겪고 기록해 뒀다.
 *
 * <p>그래서 {@code PushService}와 <b>같은 조건</b>을 건다. 순서에 기대지 않고, "설정됨"의
 * 정의도 {@link WebPushProperties#isConfigured()} 하나로 유지된다.
 */
@Component
@Conditional(WebPushProperties.Configured.class)
class WebPushChannel implements NotificationChannel {

    static final String WEB_PUSH = "WEB_PUSH";

    private static final Logger log = LoggerFactory.getLogger(WebPushChannel.class);

    private static final int GONE = 410;
    private static final int NOT_FOUND = 404;

    private final PushSubscriptionRepository subscriptions;
    private final WebPushSender sender;
    private final ObjectMapper objectMapper;

    WebPushChannel(PushSubscriptionRepository subscriptions, WebPushSender sender, ObjectMapper objectMapper) {
        this.subscriptions = subscriptions;
        this.sender = sender;
        this.objectMapper = objectMapper;
    }

    @Override
    public String name() {
        return WEB_PUSH;
    }

    @Override
    public boolean canSend(Long userId) {
        return subscriptions.existsByUserId(userId);
    }

    /**
     * 기기마다 한 번씩 보낸다. 일부가 죽어 있고 일부가 살아 있는 것이 정상이며 각각 독립적으로
     * 처리한다.
     *
     * <p>죽은 구독(404·410)은 지우고 넘어간다 — 재시도해도 결과가 같다. 그 밖의 실패는 예외로
     * 올려 대기줄이 재시도하게 한다. 실패한 기기 때문에 성공한 기기에 다시 보내는 중복이 생기지만,
     * 푸시 태그가 폰 화면에서 합쳐 준다.
     */
    @Override
    public void send(Long userId, NotificationDelivery delivery) {
        String payload = payload(delivery);
        RuntimeException failure = null;
        for (PushSubscription subscription : subscriptions.findByUserId(userId)) {
            int status = sender.send(subscription, payload);
            if (status == GONE || status == NOT_FOUND) {
                subscriptions.delete(subscription);
                log.info("죽은 푸시 구독을 지웠다. user={}, status={}", userId, status);
                continue;
            }
            if (status >= 400) {
                failure = new IllegalStateException("웹 푸시가 " + status + "를 응답했다");
            }
        }
        if (failure != null) {
            throw failure;
        }
    }

    /**
     * 푸시 본문. <b>웹 알림함과 같은 문구를 쓴다.</b> 따로 만들면 {@code AP-NOTIFY-003}의 비밀값
     * 금지 규칙을 한쪽에만 적용하는 실수가 생긴다.
     *
     * <p>{@code LinkedHashMap}으로 title·body·path·tag 순서를 고정해 Jackson에 넘긴다. 손으로
     * 짠 이스케이프는 개행·탭 같은 제어문자를 놓쳐 잘못된 JSON을 만들 수 있어 걷어냈다.
     */
    private String payload(NotificationDelivery delivery) {
        Map<String, String> fields = new LinkedHashMap<>();
        fields.put("title", delivery.getTitle());
        fields.put("body", delivery.getBody());
        fields.put("path", delivery.getPath() == null ? "" : delivery.getPath());
        fields.put("tag", tag(delivery));
        return objectMapper.writeValueAsString(fields);
    }

    /**
     * 여러 기기로 나가는 재시도를 폰 화면에서 한 알림으로 합치는 키({@code ACC-PUSH-002} 인접,
     * 설계 §13). 웹 알림함 원본이 있으면 그 PK, 없으면(채팅처럼 원본이 없는 발송) 묶음 키
     * {@code dedupKey}, 둘 다 없으면 경로를 쓴다.
     */
    private String tag(NotificationDelivery delivery) {
        if (delivery.getNotificationId() != null) {
            return String.valueOf(delivery.getNotificationId());
        }
        if (delivery.getDedupKey() != null) {
            return delivery.getDedupKey();
        }
        return delivery.getPath() == null ? "" : delivery.getPath();
    }
}
