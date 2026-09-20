package com.getit.billing;

import java.io.InputStream;
import org.springframework.http.client.ClientHttpResponse;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 토스 거절 응답에서 {@code code}·{@code message}만 꺼낸다. 두 게이트웨이가 같은 추출을 하므로
 * 여기 한 곳에 둔다.
 *
 * <p><b>본문 전체를 남기지 않는 것이 요점이다</b> — 근거는 토스페이먼츠 계약 §1.8이다
 * (제공자 원문 payload를 로그에 남기지 않는다). 이 경로의 요청 본문에는
 * 카드번호·유효기간·카드비밀번호·생년월일이 실린다. {@code code}·{@code message}는 제공자가 정한
 * 거절 사유 문구라 거기 해당하지 않지만, 본문을 통째로 덤프하면 해당한다.
 *
 * <p>본문이 없거나 비었거나 JSON이 아니어도 예외를 던지지 않는다 — 전부 {@code null}로 물러나고
 * 호출부는 상태코드만이라도 남긴다.
 */
record TossErrorReason(String code, String message) {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final TossErrorReason NONE = new TossErrorReason(null, null);

    /** 오류 응답 전용이다. 2xx 본문은 호출부가 따로 읽으므로 여기로 넘기지 않는다. */
    static TossErrorReason of(ClientHttpResponse response) {
        try (InputStream body = response.getBody()) {
            return parse(body.readAllBytes());
        } catch (Exception e) {
            return NONE;
        }
    }

    static TossErrorReason parse(byte[] raw) {
        try {
            JsonNode node = MAPPER.readTree(raw);
            // stringValue(기본값)은 문자열이 아닌 노드·없는 필드에 기본값을 준다 — 본문이
            // 배열이든 빈 객체든 여기서 null로 물러난다.
            return new TossErrorReason(
                    node.path("code").stringValue(null), node.path("message").stringValue(null));
        } catch (Exception e) {
            return NONE;
        }
    }
}
