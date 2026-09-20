package com.getit.account;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/**
 * OCTOMO 호출 한 번. 제공자 계약의 정본은 docs/integrations/octomo-contract.md다.
 *
 * <p><b>성공이 200이 아니라 201이다.</b> 조회 API인데 {@code Created}를 돌려준다. 여기서는
 * 2xx 전체를 성공으로 받고 본문의 {@code exists}만 본다 — 특정 코드를 콕 집으면 제공자가
 * 200으로 바꾸는 날 조용히 전부 실패한다.
 *
 * <p>오류는 {@code statusCode}와 {@code message} 두 필드만 로그에 남긴다. 본문 전체를 남기지
 * 않는 것은 토스 게이트웨이가 상태 코드만 남겨 원인 규명을 막았던 것과 반대 방향의 실수를
 * 피하기 위해서다 — 너무 적게 남겨도, 너무 많이 남겨도 안 된다.
 */
public class OctomoRestClient implements OctomoClient {

    private static final Logger log = LoggerFactory.getLogger(OctomoRestClient.class);
    private static final String EXISTS_PATH = "/message/exists";
    private static final String QR_PATH = "/message/qr-code";

    private static final ParameterizedTypeReference<Map<String, Object>> RESPONSE_TYPE =
            new ParameterizedTypeReference<>() {
            };

    private final OctomoProperties properties;
    private final RestClient restClient;

    public OctomoRestClient(OctomoProperties properties, RestClient.Builder restClientBuilder) {
        this.properties = properties;
        this.restClient = restClientBuilder.baseUrl(properties.baseUrl()).build();
    }

    @Override
    public boolean messageExists(String mobileNum, String text) {
        Map<String, Object> response = call(EXISTS_PATH, Map.of(
                "mobileNum", mobileNum,
                "text", text,
                "withinMinutes", properties.withinMinutes()), mobileNum);
        Object exists = response.get("exists");
        if (!(exists instanceof Boolean value)) {
            throw new IllegalStateException("OCTOMO 응답에 exists가 없다");
        }
        return value;
    }

    @Override
    public String qrCodeDataUrl(String text) {
        Map<String, Object> response = call(QR_PATH, Map.of("text", text), null);
        Object qrCode = response.get("qrCode");
        if (!(qrCode instanceof String value) || value.isBlank()) {
            throw new IllegalStateException("OCTOMO 응답에 qrCode가 없다");
        }
        return value;
    }

    private Map<String, Object> call(String path, Map<String, Object> body, String mobileNum) {
        try {
            Map<String, Object> response = restClient.post()
                    .uri(path)
                    .header("Authorization", "Octomo " + properties.apiKey())
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(RESPONSE_TYPE);
            if (response == null) {
                throw new IllegalStateException("OCTOMO 응답 본문이 비었다");
            }
            return response;
        } catch (RestClientResponseException e) {
            throw translate(e, mobileNum);
        } catch (ResourceAccessException e) {
            log.warn("OCTOMO에 닿지 못했다. to={}, {}", mask(mobileNum), e.getMessage());
            throw PhoneErrors.providerUnavailable();
        }
    }

    private RuntimeException translate(RestClientResponseException e, String mobileNum) {
        Integer statusCode = null;
        String message = null;
        try {
            Map<String, Object> error = e.getResponseBodyAs(RESPONSE_TYPE);
            if (error != null) {
                Object raw = error.get("statusCode");
                statusCode = raw instanceof Number number ? number.intValue() : null;
                message = String.valueOf(error.get("message"));
            }
        } catch (RuntimeException ignored) {
            // 본문이 JSON이 아니면 상태 코드만으로 판정한다.
        }
        log.warn("OCTOMO가 거절했다. http={}, statusCode={}, message={}, to={}",
                e.getStatusCode().value(), statusCode, message, mask(mobileNum));

        HttpStatus status = HttpStatus.resolve(e.getStatusCode().value());
        if (status == HttpStatus.TOO_MANY_REQUESTS) {
            return PhoneErrors.providerRateLimited();
        }
        if (status == HttpStatus.BAD_REQUEST) {
            // 우리가 잘못된 요청을 만든 것이다. 503으로 감추면 버그가 운영에서 안 보인다.
            return new IllegalStateException("OCTOMO가 요청을 거절했다: " + message);
        }
        return PhoneErrors.providerUnavailable();
    }

    private static String mask(String mobileNum) {
        if (mobileNum == null || mobileNum.length() < 4) {
            return "****";
        }
        return "****" + mobileNum.substring(mobileNum.length() - 4);
    }
}
