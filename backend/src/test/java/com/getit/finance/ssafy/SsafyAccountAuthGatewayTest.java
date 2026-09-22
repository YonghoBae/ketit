package com.getit.finance.ssafy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withBadRequest;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.getit.common.error.ApiException;
import com.getit.contract.AccountAuthGateway;
import com.getit.contract.AccountAuthGateway.AuthFailure;
import com.getit.contract.AccountAuthGateway.CheckResult;
import com.getit.contract.ProviderOutcome;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

/**
 * 1원 인증 게이트웨이의 <b>응답 해석</b>. 정본은
 * docs/integrations/ssafy-card-payment-contract.md다.
 *
 * <p>실제 금융망을 부르지 않는다. {@link MockRestServiceServer}로 응답을 지어내
 * 우리 쪽 판정만 본다 — 제공자 동작이 아니라 계약 해석이 검증 대상이다.
 */
class SsafyAccountAuthGatewayTest {

    private static final String BASE_URL = "https://finopenapi.ssafy.test";
    private static final String API_KEY = "apikey00000000000000000000000000";
    private static final String USER_KEY = "cf1d49ba-663b-495d-9227-fc2643aa7c5e";

    private MockRestServiceServer server;
    private AccountAuthGateway gateway;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        server = MockRestServiceServer.bindTo(builder).build();
        gateway = new SsafyAccountAuthGateway(new SsafyFinanceClient(builder.build(), API_KEY), "001-1-test");
    }

    // ---- 사용자 키 확보 (CAP-12) -------------------------------------------

    @Test
    @DisplayName("계정 생성이 성공하면 그 userKey를 쓰고 조회는 부르지 않는다")
    void createsMember() {
        server.expect(requestTo(BASE_URL + "/member"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.apiKey").value(API_KEY))
                .andExpect(jsonPath("$.userId").value("seller@example.com"))
                // 계정 API는 공통 Header를 받지 않는다.
                .andExpect(jsonPath("$.Header").doesNotExist())
                .andRespond(withSuccess("""
                        {"userId":"seller@example.com","userName":"seller",
                         "institutionCode":"00100","userKey":"%s"}
                        """.formatted(USER_KEY), MediaType.APPLICATION_JSON));

        assertThat(gateway.ensureUserKey("seller@example.com")).isEqualTo(USER_KEY);
        server.verify();
    }

    @Test
    @DisplayName("E4002(이미 존재)면 재발급이 아니라 조회로 같은 키를 회수한다")
    void recoversExistingUserKey() {
        server.expect(requestTo(BASE_URL + "/member"))
                .andRespond(withBadRequest()
                        .body("""
                                {"responseCode":"E4002","responseMessage":"이미 존재하는 ID입니다."}
                                """)
                        .contentType(MediaType.APPLICATION_JSON));
        server.expect(requestTo(BASE_URL + "/member/search"))
                .andExpect(jsonPath("$.userId").value("seller@example.com"))
                .andRespond(withSuccess("""
                        {"userId":"seller@example.com","userKey":"%s"}
                        """.formatted(USER_KEY), MediaType.APPLICATION_JSON));

        assertThat(gateway.ensureUserKey("seller@example.com")).isEqualTo(USER_KEY);
        server.verify();
    }

    @Test
    @DisplayName("계정 API가 5xx면 사용자 키를 지어내지 않고 503으로 멈춘다")
    void memberServerErrorStops() {
        server.expect(requestTo(BASE_URL + "/member")).andRespond(withServerError());

        assertThatThrownBy(() -> gateway.ensureUserKey("seller@example.com"))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("제공자");
    }

    // ---- 예금주 조회 (AC-ACC-BANK-002, CAP-13) ----------------------------

    @Test
    @DisplayName("예금주 조회는 bankCode와 userName을 정본으로 돌려준다")
    void lookupHolder() {
        server.expect(requestTo(
                        BASE_URL + "/edu/demandDeposit/inquireDemandDepositAccountHolderName"))
                .andExpect(jsonPath("$.accountNo").value("0011234567890"))
                .andExpect(jsonPath("$.Header.userKey").value(USER_KEY))
                .andExpect(jsonPath("$.Header.institutionCode").value("00100"))
                .andExpect(jsonPath("$.Header.fintechAppNo").value("001"))
                .andRespond(withSuccess("""
                        {"Header":{"responseCode":"H0000"},
                         "REC":{"bankCode":"001","bankName":"한국은행",
                                "accountNo":"0011234567890","userName":"홍길동","currency":"KRW"}}
                        """, MediaType.APPLICATION_JSON));

        Optional<AccountAuthGateway.AccountHolder> holder =
                gateway.lookupHolder(USER_KEY, "0011234567890");

        assertThat(holder).isPresent();
        assertThat(holder.get().bankCode()).isEqualTo("001");
        assertThat(holder.get().holderName()).isEqualTo("홍길동");
    }

    @Test
    @DisplayName("제공자가 계좌를 거절하면 빈 값이다 — 호출자가 422로 옮긴다")
    void lookupHolderRejected() {
        server.expect(requestTo(
                        BASE_URL + "/edu/demandDeposit/inquireDemandDepositAccountHolderName"))
                .andRespond(withBadRequest()
                        .body("""
                                {"Header":{"responseCode":"A1003","responseMessage":"계좌번호"}}
                                """)
                        .contentType(MediaType.APPLICATION_JSON));

        assertThat(gateway.lookupHolder(USER_KEY, "0000000000000")).isEmpty();
    }

    @Test
    @DisplayName("통신 실패는 계좌 거절이 아니다 — 빈 값이 아니라 503으로 멈춘다")
    void lookupHolderServerError() {
        server.expect(requestTo(
                        BASE_URL + "/edu/demandDeposit/inquireDemandDepositAccountHolderName"))
                .andRespond(withServerError());

        assertThatThrownBy(() -> gateway.lookupHolder(USER_KEY, "0011234567890"))
                .isInstanceOf(ApiException.class);
    }

    // ---- 1원 송금 --------------------------------------------------------

    @Test
    @DisplayName("1원 송금은 마커가 채번한 기관거래고유번호를 그대로 싣는다")
    void openAuthUsesMarkerTxId() {
        server.expect(requestTo(BASE_URL + "/edu/accountAuth/openAccountAuth"))
                .andExpect(jsonPath("$.Header.institutionTransactionUniqueNo")
                        .value("20260908103000123456"))
                .andExpect(jsonPath("$.authText").value("GETIT"))
                .andRespond(withSuccess("""
                        {"Header":{"responseCode":"H0000"},
                         "REC":{"transactionUniqueNo":1001,"accountNo":"0011234567890"}}
                        """, MediaType.APPLICATION_JSON));

        ProviderOutcome outcome = gateway.openAuth(
                USER_KEY, "20260908103000123456", "0011234567890", "GETIT");

        assertThat(outcome).isEqualTo(ProviderOutcome.SUCCEEDED);
        server.verify();
    }

    @Test
    @DisplayName("1원 송금이 5xx면 UNKNOWN이다 — 재송금하지 않는다")
    void openAuthUnknown() {
        server.expect(requestTo(BASE_URL + "/edu/accountAuth/openAccountAuth"))
                .andRespond(withServerError());

        assertThat(gateway.openAuth(USER_KEY, "tx", "0011234567890", "GETIT"))
                .isEqualTo(ProviderOutcome.UNKNOWN);
    }

    // ---- 인증코드 검증 (CAP-10, 확정 3) -----------------------------------

    @Test
    @DisplayName("H0000 + REC.status=FAIL을 성공으로 오판하지 않는다")
    void h0000WithFailStatusIsNotSuccess() {
        server.expect(requestTo(BASE_URL + "/edu/accountAuth/checkAuthCode"))
                .andRespond(withSuccess("""
                        {"Header":{"responseCode":"H0000"},
                         "REC":{"status":"FAIL","transactionUniqueNo":1002}}
                        """, MediaType.APPLICATION_JSON));

        CheckResult result = gateway.checkAuth(USER_KEY, "tx", "0011234567890", "GETIT", "1234");

        assertThat(result.outcome()).isEqualTo(ProviderOutcome.FAILED);
        assertThat(result.failure()).isEqualTo(AuthFailure.MISMATCH);
    }

    @Test
    @DisplayName("H0000 + REC.status=SUCCESS만 성공이다")
    void checkAuthSucceeds() {
        server.expect(requestTo(BASE_URL + "/edu/accountAuth/checkAuthCode"))
                .andExpect(jsonPath("$.authCode").value("1234"))
                .andRespond(withSuccess("""
                        {"Header":{"responseCode":"H0000"},"REC":{"status":"SUCCESS"}}
                        """, MediaType.APPLICATION_JSON));

        assertThat(gateway.checkAuth(USER_KEY, "tx", "0011234567890", "GETIT", "1234").outcome())
                .isEqualTo(ProviderOutcome.SUCCEEDED);
    }

    @Test
    @DisplayName("A1086은 원 송금 미도달, A1087은 만료, A1088·A1090은 불일치로 옮긴다")
    void mapsFailureCodes() {
        assertThat(checkWithCode("A1086").failure()).isEqualTo(AuthFailure.NOT_ISSUED);
        assertThat(checkWithCode("A1087").failure()).isEqualTo(AuthFailure.EXPIRED);
        assertThat(checkWithCode("A1088").failure()).isEqualTo(AuthFailure.MISMATCH);
        assertThat(checkWithCode("A1090").failure()).isEqualTo(AuthFailure.MISMATCH);
    }

    @Test
    @DisplayName("분류되지 않은 거절은 '코드가 틀렸다'로 말하지 않고 미확정으로 남긴다")
    void unmappedRejectionIsUnknown() {
        CheckResult result = checkWithCode("A1089");

        assertThat(result.outcome()).isEqualTo(ProviderOutcome.UNKNOWN);
        assertThat(result.failure()).isNull();
    }

    private CheckResult checkWithCode(String responseCode) {
        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        MockRestServiceServer single = MockRestServiceServer.bindTo(builder).build();
        single.expect(requestTo(BASE_URL + "/edu/accountAuth/checkAuthCode"))
                .andRespond(withBadRequest()
                        .body("{\"Header\":{\"responseCode\":\"%s\"}}".formatted(responseCode))
                        .contentType(MediaType.APPLICATION_JSON));
        AccountAuthGateway single_gateway =
                new SsafyAccountAuthGateway(new SsafyFinanceClient(builder.build(), API_KEY), "001-1-test");
        return single_gateway.checkAuth(USER_KEY, "tx", "0011234567890", "GETIT", "9999");
    }
}
