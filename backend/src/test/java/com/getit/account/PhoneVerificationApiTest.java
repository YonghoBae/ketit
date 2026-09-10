package com.getit.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.getit.TestcontainersConfiguration;
import com.getit.common.security.JwtTokenService;
import com.getit.common.security.Role;
import com.jayway.jsonpath.JsonPath;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * 휴대전화 인증 계약. 정본은 docs/api/account-api.md §3과 {@code ACC-PHONE-001~003}이다.
 *
 * <p>확인하려는 것이 셋이다. <b>코드가 응답으로 새지 않는 것</b>, <b>5회 실패한 코드는 정답으로도
 * 통과하지 않는 것</b>({@code ACC-PHONE-002}), 그리고 <b>인증된 번호가 계정 하나에만 속하는
 * 것</b>({@code ACC-PHONE-003}). 코드는 SMS로만 나가므로 발송기를 가로채 꺼내 쓴다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({TestcontainersConfiguration.class, PhoneVerificationApiTest.CapturingSmsConfig.class})
@TestPropertySource(properties = "getit.scheduling.enabled=false")
class PhoneVerificationApiTest {

    /** 이 테스트만 쓰는 이메일 도메인. 같은 컨테이너를 다른 클래스와 공유한다. */
    private static final String DOMAIN = "@phone.test";
    private static final long OWNER = 7001L;
    private static final long OTHER = 7002L;
    private static final String NUMBER = "01011112222";
    private static final String OTHER_NUMBER = "01033334444";
    private static final Pattern CODE_IN_SMS = Pattern.compile("인증번호 (\\d{6})");

    /**
     * 발송된 SMS를 붙잡는 발송기. 진짜 구현이 없어 {@code @ConditionalOnMissingBean}으로 등록된
     * 로깅 스텁을 이 빈이 대신한다.
     *
     * <p>발송 시점에 행이 <b>이미 커밋되어 보이는지</b>도 함께 기록한다 — {@code ACC-PHONE-001}이
     * 요구하는 "트랜잭션 밖 1회 호출"을 그렇게 확인한다. 트랜잭션 안에서 불렸다면 같은 커넥션
     * 밖에서는 그 행이 보이지 않는다.
     */
    @TestConfiguration
    static class CapturingSmsConfig {

        static final List<String> SENT = new ArrayList<>();
        static final List<Boolean> COMMITTED_AT_SEND = new ArrayList<>();

        /**
         * true면 진짜 {@code SolapiSmsSender}처럼 발송을 실패로 던진다 — 실제 구현이 이제 로그
         * 대신 {@link RuntimeException}을 던지므로, 이 더블도 같은 계약을 흉내 내야
         * {@link PhoneVerificationService}가 그 실패를 삼키는지 검증할 수 있다.
         */
        static boolean fail = false;

        // @Primary가 필요하다. 앱 쪽 대체 빈은 자동설정이 아닌 평범한 @Configuration이라
        // @ConditionalOnMissingBean이 테스트 빈보다 먼저 평가될 수 있고, 그러면 SmsSender가
        // 두 개가 되어 컨텍스트가 뜨지 않는다.
        @Bean
        @Primary
        SmsSender capturingSmsSender(JdbcClient jdbcClient) {
            return (phoneNumber, text) -> {
                if (fail) {
                    throw new IllegalStateException("솔라피가 접수하지 않았다: statusCode=4000");
                }
                SENT.add(text);
                COMMITTED_AT_SEND.add(jdbcClient
                        .sql("SELECT COUNT(*) FROM phone_verification WHERE phone_number = :n")
                        .param("n", phoneNumber)
                        .query(Long.class).single() > 0);
            };
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcClient jdbcClient;

    @Autowired
    private JwtTokenService tokenService;

    private String ownerToken;
    private String otherToken;

    @BeforeEach
    @AfterEach
    void clean() {
        jdbcClient.sql("""
                DELETE FROM phone_verification
                WHERE user_id IN (SELECT id FROM `user` WHERE email LIKE :domain)
                """).param("domain", "%" + DOMAIN).update();
        jdbcClient.sql("DELETE FROM `user` WHERE email LIKE :domain")
                .param("domain", "%" + DOMAIN).update();
        CapturingSmsConfig.SENT.clear();
        CapturingSmsConfig.COMMITTED_AT_SEND.clear();
        CapturingSmsConfig.fail = false;
    }

    @BeforeEach
    void setUp() {
        insertUser(OWNER, "owner" + DOMAIN, "번호주인");
        insertUser(OTHER, "other" + DOMAIN, "다른회원");
        ownerToken = tokenService.issueAccessToken(OWNER, Role.USER);
        otherToken = tokenService.issueAccessToken(OTHER, Role.USER);
    }

    // ---- 발급 -----------------------------------------------------------

    @Test
    @DisplayName("코드를 발급하고 커밋 이후에 SMS를 1회 보낸다. 코드는 응답에 없다 (AC-ACC-PHONE-001)")
    void issuesCodeAndSendsOnceAfterCommit() throws Exception {
        String body = mockMvc.perform(request(ownerToken, NUMBER))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").exists())
                .andExpect(jsonPath("$.phoneNumber").value(NUMBER))
                .andExpect(jsonPath("$.expiresAt").exists())
                .andExpect(jsonPath("$.remainingAttempts").value(5))
                .andReturn().getResponse().getContentAsString();

        assertThat(CapturingSmsConfig.SENT).hasSize(1);
        assertThat(CapturingSmsConfig.COMMITTED_AT_SEND).containsExactly(true);

        // 코드 원문은 응답에도, DB에도 없다 — 해시만 남는다.
        String code = codeFromSms();
        assertThat(body).doesNotContain(code);
        assertThat(jdbcClient.sql("SELECT code_hash FROM phone_verification").query(String.class).single())
                .isNotEqualTo(code).startsWith("$2");

        // 이 시점에 회원의 인증 상태는 아직 바뀌지 않는다.
        assertThat(verifiedAt(OWNER)).isNull();
        assertThat(phoneNumberOf(OWNER)).isNull();
    }

    @Test
    @DisplayName("SMS 발송이 실패해도 요청은 성공한다 — 행은 이미 커밋됐다 (AC-ACC-PHONE-001)")
    void requestSucceedsEvenWhenSmsSendFails() throws Exception {
        CapturingSmsConfig.fail = true;

        mockMvc.perform(request(ownerToken, NUMBER))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.phoneNumber").value(NUMBER));

        assertThat(CapturingSmsConfig.SENT).isEmpty();
    }

    @Test
    @DisplayName("새 요청은 이전 미검증 코드를 폐기한다 — 유효한 코드는 항상 1개다 (account-api.md §3)")
    void newRequestDiscardsPreviousCode() throws Exception {
        long first = idOf(request(ownerToken, NUMBER));
        String firstCode = codeFromSms();

        mockMvc.perform(request(ownerToken, NUMBER)).andExpect(status().isCreated());

        mockMvc.perform(verify(ownerToken, first, firstCode))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PHONE_CODE_DISCARDED"));
        assertThat(verifiedAt(OWNER)).isNull();
    }

    @Test
    @DisplayName("창 안에서 발송 요청이 상한을 넘으면 429이고 SMS를 보내지 않는다 (account-api.md §3)")
    void issuanceIsRateLimited() throws Exception {
        for (int i = 0; i < 3; i++) {
            mockMvc.perform(request(ownerToken, NUMBER)).andExpect(status().isCreated());
        }
        int sentSoFar = CapturingSmsConfig.SENT.size();

        mockMvc.perform(request(ownerToken, NUMBER))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));

        // 비용이 나가는 호출이므로 거부된 요청은 발송도 행 생성도 하지 않는다.
        assertThat(CapturingSmsConfig.SENT).hasSize(sentSoFar);
        assertThat(countVerifications()).isEqualTo(3);
    }

    @Test
    @DisplayName("번호 형식 위반은 422이고 인증 요청을 만들지 않는다 (account-api.md §3)")
    void malformedNumberIsRejected() throws Exception {
        mockMvc.perform(request(ownerToken, "0101234"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("phoneNumber"));

        assertThat(countVerifications()).isZero();
        assertThat(CapturingSmsConfig.SENT).isEmpty();
    }

    @Test
    @DisplayName("토큰이 없으면 401이다 (ACC-AUTH-004)")
    void requiresToken() throws Exception {
        mockMvc.perform(post("/api/phone-verifications")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phoneNumber\":\"" + NUMBER + "\"}"))
                .andExpect(status().isUnauthorized());
        assertThat(countVerifications()).isZero();
    }

    // ---- 검증 -----------------------------------------------------------

    @Test
    @DisplayName("정답을 넣으면 번호와 인증 시각이 기록된다 (AC-ACC-PHONE-001)")
    void verifySucceeds() throws Exception {
        long id = idOf(request(ownerToken, NUMBER));

        mockMvc.perform(verify(ownerToken, id, codeFromSms()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phoneNumber").value(NUMBER))
                .andExpect(jsonPath("$.phoneVerified").value(true))
                .andExpect(jsonPath("$.phoneVerifiedAt").exists());

        assertThat(phoneNumberOf(OWNER)).isEqualTo(NUMBER);
        assertThat(verifiedAt(OWNER)).isNotNull();
        assertThat(consumedAtOf(id)).isNotNull();
    }

    @Test
    @DisplayName("성공한 코드의 재사용은 409다 — 소진되었다 (account-api.md §3)")
    void verifiedCodeCannotBeReused() throws Exception {
        long id = idOf(request(ownerToken, NUMBER));
        String code = codeFromSms();
        mockMvc.perform(verify(ownerToken, id, code)).andExpect(status().isOk());

        mockMvc.perform(verify(ownerToken, id, code))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PHONE_CODE_DISCARDED"));
    }

    @Test
    @DisplayName("3분이 지난 코드는 409이고 인증 시각을 쓰지 않는다 (AC-ACC-PHONE-002)")
    void expiredCodeIsRejected() throws Exception {
        long id = idOf(request(ownerToken, NUMBER));
        String code = codeFromSms();
        jdbcClient.sql("""
                UPDATE phone_verification SET expires_at = DATE_SUB(NOW(6), INTERVAL 1 SECOND)
                WHERE id = :id
                """).param("id", id).update();

        mockMvc.perform(verify(ownerToken, id, code))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PHONE_CODE_EXPIRED"));
        assertThat(verifiedAt(OWNER)).isNull();
    }

    @Test
    @DisplayName("5회 실패한 코드는 폐기되어 정답으로도 통과하지 않는다 (AC-ACC-PHONE-002)")
    void fiveFailuresDiscardTheCode() throws Exception {
        long id = idOf(request(ownerToken, NUMBER));
        String code = codeFromSms();
        String wrong = wrongCodeFor(code);

        for (int attempt = 1; attempt <= 5; attempt++) {
            mockMvc.perform(verify(ownerToken, id, wrong))
                    .andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.code").value("PHONE_CODE_MISMATCH"));
            // 실패는 예외로 나가지만 시도 횟수는 커밋되어야 한다.
            assertThat(attemptCountOf(id)).isEqualTo(attempt);
        }
        assertThat(consumedAtOf(id)).isNotNull();

        mockMvc.perform(verify(ownerToken, id, code))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PHONE_CODE_DISCARDED"));
        assertThat(verifiedAt(OWNER)).isNull();
    }

    @Test
    @DisplayName("코드 형식 위반도 422이고 시도 횟수를 올린다 (account-api.md §3)")
    void malformedCodeCountsAsAnAttempt() throws Exception {
        long id = idOf(request(ownerToken, NUMBER));

        mockMvc.perform(verify(ownerToken, id, "12ab56"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("code"));

        assertThat(attemptCountOf(id)).isEqualTo(1);
        assertThat(verifiedAt(OWNER)).isNull();
    }

    @Test
    @DisplayName("타인의 인증 요청은 403, 없는 요청은 404다. ADMIN도 예외가 아니다 (escrow §1.2)")
    void ownershipAndExistence() throws Exception {
        long id = idOf(request(ownerToken, NUMBER));
        String code = codeFromSms();

        mockMvc.perform(verify(otherToken, id, code))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        // §3의 액터는 "USER(본인)"뿐이다 — 관리자가 남의 번호를 인증해 주는 경로는 없다.
        mockMvc.perform(verify(tokenService.issueAccessToken(OTHER, Role.ADMIN), id, code))
                .andExpect(status().isForbidden());
        assertThat(verifiedAt(OWNER)).isNull();
        mockMvc.perform(verify(ownerToken, 99_999L, "123456"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PHONE_VERIFICATION_NOT_FOUND"));
    }

    // ---- 번호의 소유 (ACC-PHONE-003) -------------------------------------

    @Test
    @DisplayName("이미 다른 계정이 인증한 번호는 409이고 그 계정의 인증은 그대로다 (AC-ACC-PHONE-003)")
    void verifiedNumberBelongsToExactlyOneAccount() throws Exception {
        long id = idOf(request(ownerToken, NUMBER));
        mockMvc.perform(verify(ownerToken, id, codeFromSms())).andExpect(status().isOk());
        String ownerVerifiedAt = verifiedAt(OWNER);

        CapturingSmsConfig.SENT.clear();
        mockMvc.perform(request(otherToken, NUMBER))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PHONE_NUMBER_TAKEN"));

        assertThat(CapturingSmsConfig.SENT).isEmpty();
        assertThat(verifiedAt(OWNER)).isEqualTo(ownerVerifiedAt);
        assertThat(verifiedAt(OTHER)).isNull();
    }

    @Test
    @DisplayName("번호 교체는 새 번호의 검증이 성공하는 시점에만 일어난다 (AC-ACC-PHONE-003)")
    void replacementTakesEffectOnlyOnSuccess() throws Exception {
        long first = idOf(request(ownerToken, NUMBER));
        mockMvc.perform(verify(ownerToken, first, codeFromSms())).andExpect(status().isOk());
        String firstVerifiedAt = verifiedAt(OWNER);

        // 새 번호를 제출하기만 한 단계 — 아직 이전 인증이 유효하다.
        CapturingSmsConfig.SENT.clear();
        long second = idOf(request(ownerToken, OTHER_NUMBER));
        assertThat(phoneNumberOf(OWNER)).isEqualTo(NUMBER);
        assertThat(verifiedAt(OWNER)).isEqualTo(firstVerifiedAt);

        mockMvc.perform(verify(ownerToken, second, codeFromSms())).andExpect(status().isOk());
        assertThat(phoneNumberOf(OWNER)).isEqualTo(OTHER_NUMBER);
        assertThat(verifiedAt(OWNER)).isNotEqualTo(firstVerifiedAt);
    }

    @Test
    @DisplayName("본인이 이미 인증한 번호를 다시 제출하는 것은 허용된다 (account-api.md §3)")
    void reRequestingOwnVerifiedNumberIsAllowed() throws Exception {
        long id = idOf(request(ownerToken, NUMBER));
        mockMvc.perform(verify(ownerToken, id, codeFromSms())).andExpect(status().isOk());

        mockMvc.perform(request(ownerToken, NUMBER)).andExpect(status().isCreated());
        assertThat(phoneNumberOf(OWNER)).isEqualTo(NUMBER);
        assertThat(verifiedAt(OWNER)).isNotNull();
    }

    // ---- 도우미 ---------------------------------------------------------

    private static MockHttpServletRequestBuilder request(String token, String phoneNumber) {
        return post("/api/phone-verifications")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"phoneNumber\":\"%s\"}".formatted(phoneNumber));
    }

    private static MockHttpServletRequestBuilder verify(String token, long id, String code) {
        return post("/api/phone-verifications/" + id + "/verify")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"code\":\"%s\"}".formatted(code));
    }

    private long idOf(MockHttpServletRequestBuilder builder) throws Exception {
        String body = mockMvc.perform(builder).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(body, "$.id")).longValue();
    }

    /** 마지막으로 발송된 SMS에서 코드를 꺼낸다. 코드가 나가는 경로는 여기뿐이다. */
    private static String codeFromSms() {
        assertThat(CapturingSmsConfig.SENT).isNotEmpty();
        String text = CapturingSmsConfig.SENT.get(CapturingSmsConfig.SENT.size() - 1);
        Matcher matcher = CODE_IN_SMS.matcher(text);
        assertThat(matcher.find()).as("SMS 본문에 6자리 코드가 있어야 한다: %s", text).isTrue();
        return matcher.group(1);
    }

    private static String wrongCodeFor(String code) {
        return code.equals("000000") ? "111111" : "000000";
    }

    private void insertUser(long id, String email, String nickname) {
        jdbcClient.sql("""
                INSERT INTO `user` (id, email, password_hash, nickname, created_at, updated_at)
                VALUES (:id, :email, '$2a$10$notusedinthistest', :nickname, NOW(6), NOW(6))
                """).param("id", id).param("email", email).param("nickname", nickname).update();
    }

    private String verifiedAt(long userId) {
        return jdbcClient.sql("SELECT phone_verified_at FROM `user` WHERE id = :id")
                .param("id", userId).query(String.class).optional().orElse(null);
    }

    private String phoneNumberOf(long userId) {
        return jdbcClient.sql("SELECT phone_number FROM `user` WHERE id = :id")
                .param("id", userId).query(String.class).optional().orElse(null);
    }

    private Integer attemptCountOf(long id) {
        return jdbcClient.sql("SELECT attempt_count FROM phone_verification WHERE id = :id")
                .param("id", id).query(Integer.class).single();
    }

    private String consumedAtOf(long id) {
        return jdbcClient.sql("SELECT consumed_at FROM phone_verification WHERE id = :id")
                .param("id", id).query(String.class).optional().orElse(null);
    }

    private long countVerifications() {
        return jdbcClient.sql("""
                SELECT COUNT(*) FROM phone_verification
                WHERE user_id IN (SELECT id FROM `user` WHERE email LIKE :domain)
                """).param("domain", "%" + DOMAIN).query(Long.class).single();
    }
}
