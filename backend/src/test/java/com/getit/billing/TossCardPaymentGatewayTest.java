package com.getit.billing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.getit.contract.CardPaymentGateway;
import com.getit.contract.ProviderOutcome;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

/**
 * 토스 카드 게이트웨이의 <b>응답 분류</b>. 정본은 trade-api.md §4.3의 표다.
 *
 * <p>이 분류가 틀리면 돈이 사라진다 — 실제로는 성공한 건을 {@code FAILED}로 적으면 매물이
 * 즉시 풀려 다른 사람에게 팔리고, 구매자는 대금이 빠진 채 매물을 잃는다. 그래서 상태코드별
 * 판정을 전부 고정한다.
 *
 * <p>실제 토스를 부르지 않는다. {@link MockRestServiceServer}로 응답을 지어내 <b>우리 쪽
 * 판정</b>만 본다 — 제공자 동작이 아니라 계약 해석이 검증 대상이다.
 */
class TossCardPaymentGatewayTest {

    private static final String SECRET = "test_sk_dummy";
    private static final String BASE_URL = "https://api.tosspayments.test";

    private MockRestServiceServer server;
    private CardPaymentGateway gateway;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        gateway = new TossCardPaymentGateway(
                new TossPaymentsProperties(SECRET, BASE_URL), builder);
    }

    // ---- 분류표 -----------------------------------------------------------

    @Test
    @DisplayName("2xx는 SUCCEEDED이고 paymentKey를 그대로 싣는다")
    void success() {
        server.expect(requestTo(BASE_URL + "/v1/billing/bk-1"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("""
                        {"paymentKey":"pk-1","status":"DONE","totalAmount":10000}
                        """, MediaType.APPLICATION_JSON));

        CardPaymentGateway.CardApproval result =
                gateway.approve("idem-1", "order-1", "bk-1", "getit-user-1", 10_000);

        assertThat(result.outcome()).isEqualTo(ProviderOutcome.SUCCEEDED);
        assertThat(result.providerPaymentKey()).isEqualTo("pk-1");
    }

    @Test
    @DisplayName("4xx는 FAILED다 — 문서화된 업무 거절이다")
    void clientErrorIsDecline() {
        server.expect(requestTo(BASE_URL + "/v1/billing/bk-1"))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST)
                        .body("""
                                {"code":"EXCEED_MAX_CARD_INSTALLMENT_PLAN","message":"한도 초과"}
                                """)
                        .contentType(MediaType.APPLICATION_JSON));

        assertThat(gateway.approve("idem-1", "order-1", "bk-1", "getit-user-1", 10_000).outcome())
                .isEqualTo(ProviderOutcome.FAILED);
    }

    @Test
    @DisplayName("5xx는 FAILED가 아니라 UNKNOWN이다")
    void serverErrorIsUnknown() {
        server.expect(requestTo(BASE_URL + "/v1/billing/bk-1")).andRespond(withServerError());

        assertThat(gateway.approve("idem-1", "order-1", "bk-1", "getit-user-1", 10_000).outcome())
                .isEqualTo(ProviderOutcome.UNKNOWN);
    }

    @Test
    @DisplayName("2xx인데 본문을 못 읽으면 성공으로 치지 않는다")
    void unreadableBodyIsUnknown() {
        server.expect(requestTo(BASE_URL + "/v1/billing/bk-1"))
                .andRespond(withSuccess("not json", MediaType.APPLICATION_JSON));

        assertThat(gateway.approve("idem-1", "order-1", "bk-1", "getit-user-1", 10_000).outcome())
                .isEqualTo(ProviderOutcome.UNKNOWN);
    }

    @Test
    @DisplayName("2xx인데 paymentKey가 없으면 UNKNOWN이다 — 취소할 대상이 없다")
    void missingPaymentKeyIsUnknown() {
        server.expect(requestTo(BASE_URL + "/v1/billing/bk-1"))
                .andRespond(withSuccess("{\"status\":\"DONE\"}", MediaType.APPLICATION_JSON));

        CardPaymentGateway.CardApproval result =
                gateway.approve("idem-1", "order-1", "bk-1", "getit-user-1", 10_000);

        // 성공으로 확정하면 환불할 방법이 없어진다.
        assertThat(result.outcome()).isEqualTo(ProviderOutcome.UNKNOWN);
        assertThat(result.providerPaymentKey()).isNull();
    }

    // ---- 요청 모양 --------------------------------------------------------

    @Test
    @DisplayName("승인은 Basic 인증과 호출자가 준 멱등키를 그대로 싣는다")
    void approveRequestShape() {
        String expectedAuth = "Basic " + Base64.getEncoder()
                .encodeToString((SECRET + ":").getBytes(StandardCharsets.UTF_8));

        server.expect(requestTo(BASE_URL + "/v1/billing/bk-1"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", expectedAuth))
                // 이 키를 여기서 새로 만들면 재시도가 두 번째 청구가 된다.
                .andExpect(header("Idempotency-Key", "idem-1"))
                .andExpect(jsonPath("$.customerKey").value("getit-user-7"))
                .andExpect(jsonPath("$.orderId").value("order-1"))
                .andExpect(jsonPath("$.amount").value(10_000))
                .andExpect(jsonPath("$.orderName").exists())
                .andRespond(withSuccess("{\"paymentKey\":\"pk-1\"}", MediaType.APPLICATION_JSON));

        gateway.approve("idem-1", "order-1", "bk-1", "getit-user-7", 10_000);
        server.verify();
    }

    @Test
    @DisplayName("확정은 위젯이 준 paymentKey와 같은 orderId를 보낸다")
    void confirmRequestShape() {
        server.expect(requestTo(BASE_URL + "/v1/payments/confirm"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.paymentKey").value("pk-widget"))
                .andExpect(jsonPath("$.orderId").value("order-1"))
                .andExpect(jsonPath("$.amount").value(5_000))
                .andRespond(withSuccess("{\"paymentKey\":\"pk-widget\"}", MediaType.APPLICATION_JSON));

        assertThat(gateway.confirm("idem-1", "pk-widget", "order-1", 5_000).outcome())
                .isEqualTo(ProviderOutcome.SUCCEEDED);
        server.verify();
    }

    @Test
    @DisplayName("취소는 전액이므로 cancelAmount를 보내지 않는다")
    void cancelIsAlwaysFullAmount() {
        server.expect(requestTo(BASE_URL + "/v1/payments/pk-1/cancel"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.cancelReason").exists())
                .andExpect(jsonPath("$.cancelAmount").doesNotExist())
                .andRespond(withSuccess("""
                        {"cancels":[{"transactionKey":"ck-1","cancelAmount":10000}]}
                        """, MediaType.APPLICATION_JSON));

        CardPaymentGateway.CardCancellation result = gateway.cancel("idem-1", "pk-1");

        assertThat(result.outcome()).isEqualTo(ProviderOutcome.SUCCEEDED);
        assertThat(result.providerCancelKey()).isEqualTo("ck-1");
        server.verify();
    }

    @Test
    @DisplayName("조회는 GET이고 멱등키를 싣지 않는다 — 상태를 바꾸지 않는 호출이다")
    void lookupIsReadOnly() {
        server.expect(requestTo(BASE_URL + "/v1/payments/orders/order-1"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(content().string(""))
                .andRespond(withSuccess("{\"paymentKey\":\"pk-1\"}", MediaType.APPLICATION_JSON));

        assertThat(gateway.lookupByOrderId("order-1").outcome())
                .isEqualTo(ProviderOutcome.SUCCEEDED);
        server.verify();
    }
}
