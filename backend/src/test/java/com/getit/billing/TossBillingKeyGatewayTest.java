package com.getit.billing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.getit.billing.BillingKeyGateway.CardCredentials;
import com.getit.contract.ProviderOutcome;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

/**
 * 빌링키 게이트웨이의 <b>거절 사유 로깅</b>. 분류 자체는 {@link PaymentMethodApiTest}가
 * 가짜 게이트웨이로 이미 고정해 두었으므로 여기서는 실패 경로의 로그만 본다.
 *
 * <p>발급 요청 본문에는 카드번호·카드비밀번호·생년월일이 실린다. 그래서 로그에 토스가 준
 * {@code code}·{@code message}는 들어가되 <b>요청 본문의 값은 한 조각도 들어가면 안 된다</b>
 * ({@code AP-NOTIFY-003}).
 */
class TossBillingKeyGatewayTest {

    private static final String BASE_URL = "https://api.tosspayments.test";
    private static final CardCredentials CARD =
            new CardCredentials("4330123412341234", "29", "05", "12", "900101");

    private MockRestServiceServer server;
    private BillingKeyGateway gateway;
    private ch.qos.logback.classic.Logger gatewayLogger;
    private ListAppender<ILoggingEvent> logs;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        gateway = new TossBillingKeyGateway(
                new TossPaymentsProperties("test_sk_dummy", "test_gsk_dummy", BASE_URL), builder);

        logs = new ListAppender<>();
        logs.start();
        gatewayLogger = (ch.qos.logback.classic.Logger)
                LoggerFactory.getLogger(TossBillingKeyGateway.class);
        gatewayLogger.setLevel(Level.INFO);
        gatewayLogger.addAppender(logs);
    }

    @AfterEach
    void tearDown() {
        gatewayLogger.detachAppender(logs);
        gatewayLogger.setLevel(null);
    }

    private String loggedLines() {
        return logs.list.stream()
                .map(ILoggingEvent::getFormattedMessage)
                .reduce("", (a, b) -> a + b + "\n");
    }

    @Test
    @DisplayName("발급 거절은 code·message를 남기고 카드 원문은 남기지 않는다")
    void issueDeclineLogsReasonOnly() {
        server.expect(requestTo(BASE_URL + "/v1/billing/authorizations/card"))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST)
                        .body("{\"code\":\"INVALID_CARD_EXPIRATION\",\"message\":\"유효기간 오류\"}")
                        .contentType(MediaType.APPLICATION_JSON));

        assertThat(gateway.issue("idem-1", "getit-user-1", CARD).outcome())
                .isEqualTo(ProviderOutcome.FAILED);
        assertThat(loggedLines())
                .contains("status=400")
                .contains("INVALID_CARD_EXPIRATION")
                .contains("유효기간 오류")
                .doesNotContain(CARD.number())
                .doesNotContain("\"cardPassword\"")
                .doesNotContain(CARD.identityNumber());
        server.verify();
    }

    @Test
    @DisplayName("발급 판별 불가도 사유를 남기고 UNKNOWN은 그대로다")
    void issueUnknownLogsReason() {
        server.expect(requestTo(BASE_URL + "/v1/billing/authorizations/card"))
                .andRespond(withStatus(HttpStatus.BAD_GATEWAY)
                        .body("{\"code\":\"FAILED_INTERNAL_SYSTEM_PROCESSING\",\"message\":\"내부 오류\"}")
                        .contentType(MediaType.APPLICATION_JSON));

        assertThat(gateway.issue("idem-1", "getit-user-1", CARD).outcome())
                .isEqualTo(ProviderOutcome.UNKNOWN);
        assertThat(loggedLines())
                .contains("status=502")
                .contains("FAILED_INTERNAL_SYSTEM_PROCESSING")
                .contains("내부 오류");
        server.verify();
    }

    @Test
    @DisplayName("삭제 거절·판별 불가 모두 사유를 남기고 판정은 그대로다")
    void deleteLogsReason() {
        server.expect(requestTo(BASE_URL + "/v1/billing/bk-1/delete"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND)
                        .body("{\"code\":\"NOT_FOUND_PAYMENT\",\"message\":\"없는 빌링키\"}")
                        .contentType(MediaType.APPLICATION_JSON));

        assertThat(gateway.delete("idem-1", "bk-1")).isEqualTo(ProviderOutcome.FAILED);
        assertThat(loggedLines())
                .contains("status=404").contains("NOT_FOUND_PAYMENT").contains("없는 빌링키");

        logs.list.clear();
        server.reset();
        // 본문이 JSON이 아니어도 터지지 않고 상태코드는 남는다.
        server.expect(requestTo(BASE_URL + "/v1/billing/bk-1/delete"))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE).body("<html>nope</html>"));

        assertThat(gateway.delete("idem-1", "bk-1")).isEqualTo(ProviderOutcome.UNKNOWN);
        assertThat(loggedLines()).contains("status=503").contains("code=null");
    }
}
