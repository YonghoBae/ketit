package com.getit.billing;

import com.getit.contract.ProviderOutcome;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

/**
 * 토스페이먼츠 빌링키 게이트웨이. 계약의 정본은 docs/integrations/toss-payments-contract.md다.
 *
 * <h2>응답을 셋으로만 가른다</h2>
 * <ul>
 *   <li>2xx → {@link ProviderOutcome#SUCCEEDED}</li>
 *   <li>4xx → {@link ProviderOutcome#FAILED}. 제공자가 명확히 거절한 것이며 카드 정보 문제다</li>
 *   <li>5xx·타임아웃·연결 실패 → {@link ProviderOutcome#UNKNOWN}. <b>원 호출을 재전송하지 않는다</b>
 *       — 같은 {@code Idempotency-Key}로 재시도해야 원 응답이 재생된다(§1.7 (1))</li>
 * </ul>
 *
 * <p>제공자 원문 payload를 로그에 남기지 않는다(§1.8). 실패 시 상태코드와 토스가 준
 * {@code code}·{@code message}만 남긴다 — 추출은 {@link TossErrorReason}이 한다.
 */
public class TossBillingKeyGateway implements BillingKeyGateway {

    private static final Logger log = LoggerFactory.getLogger(TossBillingKeyGateway.class);
    private static final String ISSUE_PATH = "/v1/billing/authorizations/card";
    private static final String DELETE_PATH = "/v1/billing/{billingKey}/delete";
    private static final ParameterizedTypeReference<Map<String, Object>> RESPONSE_TYPE =
            new ParameterizedTypeReference<>() {
            };

    private final RestClient restClient;
    private final String authorization;

    public TossBillingKeyGateway(TossPaymentsProperties properties, RestClient.Builder builder) {
        this.restClient = builder.baseUrl(properties.baseUrl()).build();
        // 시크릿키 뒤에 콜론을 붙이고 Base64 — 비밀번호 없는 Basic 인증이다.
        this.authorization = "Basic " + Base64.getEncoder().encodeToString(
                (properties.secretKey() + ":").getBytes(StandardCharsets.UTF_8));
    }

    @Override
    public IssuedBillingKey issue(
            String providerIdempotencyKey, String customerKey, CardCredentials card) {
        try {
            Map<String, Object> response = restClient.post()
                    .uri(ISSUE_PATH)
                    .header("Authorization", authorization)
                    .header("Idempotency-Key", providerIdempotencyKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of(
                            "customerKey", customerKey,
                            "cardNumber", card.number(),
                            "cardExpirationYear", card.expirationYear(),
                            "cardExpirationMonth", card.expirationMonth(),
                            "cardPassword", card.password(),
                            "customerIdentityNumber", card.identityNumber()))
                    .exchange((request, clientResponse) -> {
                        HttpStatusCode status = clientResponse.getStatusCode();
                        if (status.is2xxSuccessful()) {
                            return clientResponse.bodyTo(RESPONSE_TYPE);
                        }
                        // 2xx는 위에서 돌아갔다. 여기서만 오류 본문을 읽는다.
                        TossErrorReason reason = TossErrorReason.of(clientResponse);
                        if (status.is4xxClientError()) {
                            log.info("토스 빌링키 발급 거절. status={}, code={}, message={}",
                                    status.value(), reason.code(), reason.message());
                            return null;
                        }
                        log.warn("토스 빌링키 발급 판별 불가. status={}, code={}, message={}",
                                status.value(), reason.code(), reason.message());
                        throw new ProviderUnknownException();
                    });
            if (response == null) {
                return IssuedBillingKey.of(ProviderOutcome.FAILED);
            }
            Map<String, Object> issuedCard = cardOf(response);
            return new IssuedBillingKey(
                    ProviderOutcome.SUCCEEDED,
                    String.valueOf(response.get("billingKey")),
                    stringOf(issuedCard, "number"),
                    stringOf(issuedCard, "issuerCode"),
                    stringOf(issuedCard, "cardType"));
        } catch (ProviderUnknownException e) {
            return IssuedBillingKey.of(ProviderOutcome.UNKNOWN);
        } catch (RuntimeException e) {
            // 연결 실패·타임아웃. 도달했는지 알 수 없으므로 UNKNOWN이다.
            log.warn("토스 빌링키 발급 호출 실패: {}", e.toString());
            return IssuedBillingKey.of(ProviderOutcome.UNKNOWN);
        }
    }

    @Override
    public ProviderOutcome delete(String providerIdempotencyKey, String billingKey) {
        try {
            return restClient.post()
                    .uri(DELETE_PATH, billingKey)
                    .header("Authorization", authorization)
                    .header("Idempotency-Key", providerIdempotencyKey)
                    .exchange((request, clientResponse) -> {
                        HttpStatusCode status = clientResponse.getStatusCode();
                        if (status.is2xxSuccessful()) {
                            return ProviderOutcome.SUCCEEDED;
                        }
                        TossErrorReason reason = TossErrorReason.of(clientResponse);
                        if (status.is4xxClientError()) {
                            // 이미 삭제된 키일 수 있다. 사용자 관점의 해지는 이미 끝났다.
                            log.info("토스 빌링키 삭제 거절. status={}, code={}, message={}",
                                    status.value(), reason.code(), reason.message());
                            return ProviderOutcome.FAILED;
                        }
                        log.warn("토스 빌링키 삭제 판별 불가. status={}, code={}, message={}",
                                status.value(), reason.code(), reason.message());
                        return ProviderOutcome.UNKNOWN;
                    });
        } catch (RuntimeException e) {
            log.warn("토스 빌링키 삭제 호출 실패: {}", e.toString());
            return ProviderOutcome.UNKNOWN;
        }
    }

    /** 응답의 카드 객체에서 마스킹 번호를 꺼낸다. 없으면 등록 시 표기를 유지한다. */
    /**
     * 응답의 {@code card} 객체. 마스킹 번호·발급사·카드 종류가 전부 여기 있다.
     *
     * <p>{@code cardCompany}·{@code cardNumber}는 보지 않는다 — 토스 버전 2024-06-01부터
     * 응답에서 빠졌고 {@code card.issuerCode}·{@code card.number}가 그 자리를 대신한다.
     */
    @SuppressWarnings("unchecked")
    private static Map<String, Object> cardOf(Map<String, Object> response) {
        Object card = response.get("card");
        return card instanceof Map<?, ?> map ? (Map<String, Object>) map : Map.of();
    }

    private static String stringOf(Map<String, Object> card, String key) {
        Object value = card.get(key);
        return value == null ? null : String.valueOf(value);
    }

    /** 5xx를 UNKNOWN으로 옮기기 위한 내부 신호. 밖으로 나가지 않는다. */
    private static final class ProviderUnknownException extends RuntimeException {

        private ProviderUnknownException() {
            super(null, null, false, false);
        }
    }
}
