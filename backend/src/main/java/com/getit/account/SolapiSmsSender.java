package com.getit.account;

import java.time.Instant;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

/**
 * 솔라피로 SMS 한 통을 보낸다. 제공자 계약의 정본은
 * docs/integrations/solapi-sms-contract.md다.
 *
 * <p><b>실패를 던지지 않는다.</b> 발송 실패는 인증을 성립시키지도, 이미 커밋된 인증 요청을
 * 되돌리지도 않는다({@code ACC-PHONE-001}). 거래 알림 쪽도 같은 규율이다
 * ({@code AP-NOTIFY-003}). 그래서 호출자는 이 메서드가 조용히 끝나는 것을 전제로 한다.
 *
 * <p>{@code @Primary}인 이유는 대체 발송기와의 경쟁 때문이다.
 * {@code @ConditionalOnMissingBean}은 자동설정 클래스에서만 평가 순서가 보장되므로, 실제
 * 구현 쪽에서 우선순위를 명시해 두 빈이 함께 남는 상황을 없앤다.
 *
 * <p>키가 설정되지 않은 환경(로컬·테스트)에서는 이 빈이 만들어지지 않는다 —
 * {@link SolapiSmsSenderConfig}가 그 판정을 한다.
 */
public class SolapiSmsSender implements SmsSender {

    private static final Logger log = LoggerFactory.getLogger(SolapiSmsSender.class);
    private static final String SEND_PATH = "/messages/v4/send";

    /** 접수 성공. 이통사 전달 결과는 이 응답이 말하지 않는다. */
    private static final String ACCEPTED = "2000";

    private static final ParameterizedTypeReference<Map<String, Object>> RESPONSE_TYPE =
            new ParameterizedTypeReference<>() {
            };

    private final SolapiProperties properties;
    private final RestClient restClient;
    private final SolapiSignature signature = new SolapiSignature();

    public SolapiSmsSender(SolapiProperties properties, RestClient.Builder restClientBuilder) {
        this.properties = properties;
        this.restClient = restClientBuilder.baseUrl(properties.baseUrl()).build();
    }

    @Override
    public void send(String phoneNumber, String text) {
        try {
            Map<String, Object> response = restClient.post()
                    .uri(SEND_PATH)
                    .header("Authorization", signature.authorizationHeader(
                            properties.apiKey(), properties.apiSecret(), Instant.now()))
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("message", Map.of(
                            "to", phoneNumber,
                            "from", properties.sender(),
                            "text", text)))
                    .retrieve()
                    .body(RESPONSE_TYPE);

            String statusCode = response == null ? null : String.valueOf(response.get("statusCode"));
            if (!ACCEPTED.equals(statusCode)) {
                // 본문을 로그에 남기지 않는다 — 인증코드가 그 안에 있다.
                log.warn("솔라피가 접수하지 않았다. statusCode={}, statusMessage={}",
                        statusCode, response == null ? null : response.get("statusMessage"));
            }
        } catch (RuntimeException e) {
            // 여기서 던지면 이미 커밋된 인증 요청이 500으로 나간다. 회원은 재요청하면 된다.
            log.warn("솔라피 발송 실패. 인증 요청은 그대로 유효하다: {}", e.toString());
        }
    }
}
