package com.getit.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HexFormat;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

/**
 * 솔라피 발송기. 계약의 정본은 docs/integrations/solapi-sms-contract.md다.
 *
 * <p>네트워크를 타지 않는다 — 나가는 요청의 <b>모양</b>과 <b>실패가 던진다는 것</b>을 확인한다.
 * 실패를 삼킬지는 호출자({@link PhoneVerificationService}·거래 알림 채널)가 정한다. 실제
 * 발송은 키가 있는 환경에서만 일어나고 그건 이 테스트의 범위가 아니다.
 */
class SolapiSmsSenderTest {

    private static final String API_KEY = "NCSTEST0000000000";
    private static final String API_SECRET = "SECRET00000000000000000000000000";
    private static final String SENDER = "01000000000";
    private static final Pattern AUTH = Pattern.compile(
            "HMAC-SHA256 apiKey=(?<key>[^,]+), date=(?<date>[^,]+), "
                    + "salt=(?<salt>[^,]+), signature=(?<signature>[0-9a-f]{64})");

    private RestClient.Builder builder;
    private MockRestServiceServer server;
    private SmsSender sender;

    @BeforeEach
    void setUp() {
        builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        sender = new SolapiSmsSender(
                new SolapiProperties(API_KEY, API_SECRET, SENDER, "https://api.solapi.test"),
                builder);
    }

    @Test
    @DisplayName("문서가 정한 경로·헤더·본문으로 한 번 보낸다")
    void sendsOneRequestInTheDocumentedShape() {
        server.expect(requestTo("https://api.solapi.test/messages/v4/send"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Content-Type", MediaType.APPLICATION_JSON_VALUE))
                .andExpect(jsonPath("$.message.to").value("01012345678"))
                .andExpect(jsonPath("$.message.from").value(SENDER))
                .andExpect(jsonPath("$.message.text").value("[GETIT] 인증번호 090924"))
                .andRespond(withSuccess("""
                        {"groupId":"G4V2","messageId":"M1","statusCode":"2000",
                         "statusMessage":"정상 접수(이통사로 접수 예정)"}
                        """, MediaType.APPLICATION_JSON));

        sender.send("01012345678", "[GETIT] 인증번호 090924");

        server.verify();
    }

    @Test
    @DisplayName("Authorization은 apiKey·date·salt·signature 네 조각이고 서명은 date+salt의 HMAC이다")
    void authorizationHeaderFollowsTheApiKeyScheme() {
        server.expect(requestTo("https://api.solapi.test/messages/v4/send"))
                .andExpect(request -> {
                    String value = request.getHeaders().getFirst("Authorization");
                    Matcher matcher = AUTH.matcher(value == null ? "" : value);
                    assertThat(matcher.matches())
                            .as("Authorization 형식: %s", value).isTrue();
                    assertThat(matcher.group("key")).isEqualTo(API_KEY);
                    // 서명은 date + salt를 apiSecret으로 HMAC-SHA256한 hex다.
                    assertThat(matcher.group("signature")).isEqualTo(
                            hmacHex(matcher.group("date") + matcher.group("salt")));
                    // 시각은 ISO-8601이어야 한다 — 제공자가 오차를 검사한다.
                    assertThat(Instant.parse(matcher.group("date"))).isNotNull();
                })
                .andRespond(withSuccess("{\"statusCode\":\"2000\"}", MediaType.APPLICATION_JSON));

        sender.send("01012345678", "본문");

        server.verify();
    }

    @Test
    @DisplayName("제공자 호출이 실패하면 던진다 — 삼킬지는 호출자가 정한다")
    void providerFailurePropagates() {
        server.expect(requestTo("https://api.solapi.test/messages/v4/send"))
                .andRespond(withServerError());

        assertThatThrownBy(() -> sender.send("01012345678", "본문"))
                .isInstanceOf(RuntimeException.class);

        server.verify();
    }

    @Test
    @DisplayName("접수 코드가 2000이 아니면 던진다")
    void rejectedMessagePropagates() {
        server.expect(requestTo("https://api.solapi.test/messages/v4/send"))
                .andRespond(withSuccess("""
                        {"statusCode":"3014","statusMessage":"등록되지 않은 발신번호입니다"}
                        """, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> sender.send("01012345678", "본문"))
                .isInstanceOf(RuntimeException.class);

        server.verify();
    }

    private static String hmacHex(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(API_SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
