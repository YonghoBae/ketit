package com.getit.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.getit.common.error.ApiException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

/**
 * OCTOMO 응답을 우리 계약으로 옮기는 규칙(설계 §7)을 고정한다.
 *
 * <p>이 클래스에서 가장 중요한 항목은 <b>201을 성공으로 받는지</b>다. 조회 API인데
 * {@code Created}를 돌려주며, 200만 성공으로 보면 모든 인증이 조용히 실패한다.
 */
class OctomoRestClientTest {

    private static final String EXISTS_URL =
            "https://api.octoverse.kr/octomo/v1/public/message/exists";
    private static final String QR_URL =
            "https://api.octoverse.kr/octomo/v1/public/message/qr-code";

    private MockRestServiceServer server;
    private OctomoRestClient client;

    private void given(OctomoProperties properties) {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new OctomoRestClient(properties, builder);
    }

    private static OctomoProperties properties() {
        return new OctomoProperties("test-key", "https://api.octoverse.kr/octomo/v1/public", 10);
    }

    @Test
    @DisplayName("201과 exists=true는 성공이다 — 200이 아니라 201인 것이 이 계약의 함정이다")
    void treatsCreatedAsSuccess() {
        given(properties());
        server.expect(requestTo(EXISTS_URL))
                .andExpect(header("Authorization", "Octomo test-key"))
                .andExpect(content().json("""
                        {"mobileNum":"01012345678","text":"GETIT 482913","withinMinutes":10}"""))
                .andRespond(withStatus(HttpStatus.CREATED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"exists\":true}"));

        assertThat(client.messageExists("01012345678", "GETIT 482913")).isTrue();
        server.verify();
    }

    @Test
    @DisplayName("exists=false는 오류가 아니다 — 아직 문자가 오지 않았을 뿐이다")
    void notYetArrivedIsNotAnError() {
        given(properties());
        server.expect(requestTo(EXISTS_URL))
                .andRespond(withStatus(HttpStatus.CREATED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"exists\":false}"));

        assertThat(client.messageExists("01012345678", "GETIT 482913")).isFalse();
    }

    @Test
    @DisplayName("401은 503이다 — 키 문제는 설정 결함이고 사용자가 할 수 있는 일이 없다")
    void unauthorizedBecomesServiceUnavailable() {
        given(properties());
        server.expect(requestTo(EXISTS_URL))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {"statusCode":401,"message":"Invalid API Key","error":"Unauthorized"}"""));

        assertThatThrownBy(() -> client.messageExists("01012345678", "GETIT 482913"))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> assertThat(((ApiException) e).status())
                        .isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));
    }

    @Test
    @DisplayName("429는 429로 그대로 전달한다")
    void tooManyRequestsPassesThrough() {
        given(properties());
        server.expect(requestTo(EXISTS_URL))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {"statusCode":429,"message":"월 API 호출 한도를 초과했습니다."}"""));

        assertThatThrownBy(() -> client.messageExists("01012345678", "GETIT 482913"))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> assertThat(((ApiException) e).status())
                        .isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
    }

    @Test
    @DisplayName("400은 우리 버그다 — 503으로 감추지 않고 500으로 터뜨린다")
    void badRequestIsOurBug() {
        given(properties());
        server.expect(requestTo(EXISTS_URL))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {"statusCode":400,"message":"mobileNum은 010으로 시작하는 11자리 숫자여야 합니다."}"""));

        assertThatThrownBy(() -> client.messageExists("01012345678", "GETIT 482913"))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    @DisplayName("QR은 data URL을 그대로 돌려준다")
    void returnsQrDataUrl() {
        given(properties());
        server.expect(requestTo(QR_URL))
                .andExpect(content().json("{\"text\":\"GETIT 482913\"}"))
                .andRespond(withStatus(HttpStatus.CREATED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"qrCode\":\"data:image/png;base64,AAAA\"}"));

        assertThat(client.qrCodeDataUrl("GETIT 482913")).isEqualTo("data:image/png;base64,AAAA");
    }

    @Test
    @DisplayName("2xx인데 exists 필드가 없으면 실패로 본다")
    void missingExistsFieldFails() {
        given(properties());
        server.expect(requestTo(EXISTS_URL))
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.messageExists("01012345678", "GETIT 482913"))
                .isInstanceOf(IllegalStateException.class);
    }
}
