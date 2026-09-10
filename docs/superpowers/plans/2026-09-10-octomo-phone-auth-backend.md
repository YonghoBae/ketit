# OCTOMO 휴대전화 인증 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 휴대전화 인증을 Solapi(서버가 보내는 MT)에서 OCTOMO(사용자가 보내는 MO)로 바꾸고, 회원가입에 인증된 번호를 필수로 만든다.

**Architecture:** OCTOMO 게이트웨이(`OctomoClient`)를 키가 있을 때만 만드는 조건부 빈으로 두고, 기존 `phone_verification` 테이블 하나를 확장해 세 목적(`SIGNUP`·`CHANGE`·`PASSWORD_RESET`)을 함께 담는다. 엔드포인트는 발급과 확인 둘이며, 확인은 사용자가 버튼을 누를 때만 제공자를 호출한다. Solapi는 알림 발송 전용으로 물러난다.

**Tech Stack:** Java 21 · Spring Boot 3 · Spring Data JPA · Flyway · MySQL 8.4 · `RestClient` · JUnit 5 · MockMvc · `MockRestServiceServer` · Testcontainers

**Spec:** `docs/superpowers/specs/2026-09-10-octomo-phone-auth-design.md`

**Jira:** S15P21B105-118 (후속 S15P21B105-119가 이 작업을 기다린다)

**Branch:** `feature/S15P21B105-118-octomo-phone-auth` (이미 만들어져 있고 스펙 커밋 `54c47d4`가 올라가 있다)

## Global Constraints

- **적용된 마이그레이션 파일은 절대 수정하지 않는다.** `validate-on-migrate: true`라 수정하면 부팅이 멈춘다. 새 파일은 `V22__octomo_phone_verification.sql` 하나이며 이 번호를 쓴다(V21은 웹 푸시, V40은 다른 개발자 예약 범위).
- **조건부 빈 판정에 `@ConditionalOnProperty`를 쓰지 않는다.** 빈 문자열도 "존재"로 세어 조용히 깨진다. `WebPushProperties.Configured`처럼 `Condition` 구현체가 `isConfigured()`를 그대로 호출하게 한다.
- **OCTOMO 조회 API의 성공 응답은 `201`이다.** `200`만 성공으로 취급하면 모든 인증이 실패한다.
- **문자 본문에 서비스 접두사를 박는다.** 정확히 `GETIT ` + 6자리 숫자 (예: `GETIT 482913`). 대표번호 `1666-3538`을 모든 고객사가 공유하고 본문은 완전 일치이므로, 접두사가 없으면 타 서비스 코드와 충돌해 오인증이 된다.
- **`mobileNum`은 `010`으로 시작하는 11자리 숫자다.** 정규식 `^010\d{8}$`. 하이픈·국가번호 불가.
- **코드 TTL은 5분, `withinMinutes`는 10이다.** 두 값이 다른 것은 의도다 — 만료 판정은 우리 `expires_at`이 하고 조회 창은 그보다 넉넉해야 경계에서 문자를 놓치지 않는다.
- **인증 건당 확인 호출 상한은 10회다.** 무료 플랜 월 10,000 호출을 서버가 지킨다.
- **번호 발급 속도 제한은 같은 번호로 3분에 3건이다.** 회원이 아니라 번호 기준인 것은 로그인 전 경로이기 때문이다.
- **제공자 오류는 `statusCode`와 `message` 두 필드만 로그에 남긴다.** 본문 전체를 남기지 않는다.
- **번호는 로그에 마스킹한다.** 뒤 4자리만 남긴다(`SolapiSmsSenderConfig`의 기존 방식과 같다).
- **테스트는 OCTOMO를 실제로 호출하지 않는다.** 게이트웨이 단위 테스트는 `MockRestServiceServer`, 통합 테스트는 `@TestConfiguration`으로 스텁 빈을 주입한다.
- **커밋 메시지는 Conventional Commits, 한국어, 마침표 없음.** Jira 키는 커밋에 쓰지 않는다(MR 제목에만).
- 테스트 실행은 `cd backend && ./gradlew test`. 현재 기준선은 604개 통과다.

---

## 파일 구조

### 새로 만드는 파일

| 경로 | 책임 |
|---|---|
| `backend/src/main/resources/db/migration/V22__octomo_phone_verification.sql` | `phone_verification` 스키마 개정 |
| `backend/src/main/java/com/getit/account/OctomoProperties.java` | OCTOMO 설정 + `isConfigured()` + `Configured` 조건 |
| `backend/src/main/java/com/getit/account/OctomoClient.java` | 게이트웨이 인터페이스. 테스트가 여기를 스텁한다 |
| `backend/src/main/java/com/getit/account/OctomoRestClient.java` | 실제 HTTP 구현과 오류 매핑 |
| `backend/src/main/java/com/getit/account/OctomoConfig.java` | 키가 있을 때만 `OctomoClient` 빈을 만든다 |
| `backend/src/main/java/com/getit/account/VerificationPurpose.java` | `SIGNUP` · `CHANGE` · `PASSWORD_RESET` |
| `backend/src/main/java/com/getit/account/dto/IssueChannel.java` | `MOBILE` · `PC` |
| `backend/src/main/java/com/getit/account/dto/PhoneCheckResponse.java` | 확인 응답 |
| `backend/src/test/java/com/getit/account/OctomoRestClientTest.java` | 응답·오류 매핑 단위 테스트 |
| `backend/src/test/java/com/getit/account/OctomoConfigConditionTest.java` | 조건부 빈 테스트 |
| `backend/src/test/java/com/getit/account/StubOctomoClient.java` | 통합 테스트용 스텁 |
| `docs/integrations/octomo-contract.md` | 제공자 계약 정본 |

### 고치는 파일

| 경로 | 무엇을 |
|---|---|
| `backend/src/main/java/com/getit/account/PhoneVerification.java` | 컬럼 교체(`code`·`purpose`·`verifiedAt`·`checkCount`), `codeHash`·`attemptCount` 제거 |
| `backend/src/main/java/com/getit/account/PhoneVerificationRepository.java` | 번호 기준 조회로 교체, `recordFailedAttempt` 제거 |
| `backend/src/main/java/com/getit/account/PhoneVerificationService.java` | 전면 재작성. `SmsSender` 의존 제거 |
| `backend/src/main/java/com/getit/account/PhoneVerificationController.java` | `verify` → `check` |
| `backend/src/main/java/com/getit/account/PhoneErrors.java` | 코드 대조 관련 오류 제거, 제공자·미인증 오류 추가 |
| `backend/src/main/java/com/getit/account/dto/PhoneVerificationRequest.java` | `purpose`·`channel` 추가, 번호 정규식 강화 |
| `backend/src/main/java/com/getit/account/dto/PhoneVerificationResponse.java` | 코드·QR·`sms:` URI를 싣는다 |
| `backend/src/main/java/com/getit/account/dto/SignupRequest.java` | `phoneVerificationId` 추가 |
| `backend/src/main/java/com/getit/account/AuthService.java` | 가입에서 인증 건을 소진하고 번호를 기록 |
| `backend/src/main/java/com/getit/account/AuthController.java` | 클래스 주석의 "비밀번호 재설정은 없다" 유지(119에서 고친다), 가입 설명 갱신 |
| `backend/src/main/java/com/getit/account/UserRepository.java` | `existsByPhoneNumberAndPhoneVerifiedAtIsNotNull` 추가 |
| `backend/src/main/java/com/getit/common/security/SecurityConfig.java` | 인증 발급·확인 두 경로를 공개 POST에 추가 |
| `backend/src/main/java/com/getit/account/SmsSenderFallbackConfig.java` | `log-code` 분기 제거 |
| `backend/src/main/resources/application.yml` | `getit.octomo.*` 추가, `getit.sms.log-code` 제거 |
| `backend/.env.example` | `GETIT_OCTOMO_API_KEY` 추가, `GETIT_SMS_LOG_CODE` 제거 |

### 삭제하는 파일

| 경로 | 이유 |
|---|---|
| `backend/src/main/java/com/getit/account/dto/VerifyPhoneRequest.java` | 코드를 제출하는 단계가 없어졌다 |
| `backend/src/main/java/com/getit/account/dto/PhoneVerifiedResponse.java` | 확인 응답이 `PhoneCheckResponse`로 바뀐다 |

---

## Task 1: OCTOMO 게이트웨이

제공자 호출만 담는다. 도메인 로직도 DB도 건드리지 않으므로 기존 코드가 하나도 깨지지 않는다.

**Files:**
- Create: `backend/src/main/java/com/getit/account/OctomoProperties.java`
- Create: `backend/src/main/java/com/getit/account/OctomoClient.java`
- Create: `backend/src/main/java/com/getit/account/OctomoRestClient.java`
- Create: `backend/src/main/java/com/getit/account/OctomoConfig.java`
- Modify: `backend/src/main/java/com/getit/account/PhoneErrors.java`
- Modify: `backend/src/main/resources/application.yml`
- Modify: `backend/.env.example`
- Test: `backend/src/test/java/com/getit/account/OctomoRestClientTest.java`
- Test: `backend/src/test/java/com/getit/account/OctomoConfigConditionTest.java`

**Interfaces:**
- Consumes: 없음
- Produces:
  - `interface OctomoClient { boolean messageExists(String mobileNum, String text); String qrCodeDataUrl(String text); }`
  - `record OctomoProperties(String apiKey, String baseUrl, int withinMinutes)` — `boolean isConfigured()`, `static class Configured implements Condition`
  - `PhoneErrors.providerUnavailable()` → 503 `PROVIDER_UNAVAILABLE`
  - `PhoneErrors.providerRateLimited()` → 429 `RATE_LIMITED`

- [ ] **Step 1: 설정 레코드를 쓴다**

`backend/src/main/java/com/getit/account/OctomoProperties.java`:

```java
package com.getit.account;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.core.env.Environment;
import org.springframework.core.type.AnnotatedTypeMetadata;

/**
 * OCTOMO MO 문자 인증 설정. 계약의 정본은 docs/integrations/octomo-contract.md다.
 *
 * <p>{@code apiKey}가 비어 있으면 {@link OctomoConfig}가 {@link OctomoClient} 빈을 만들지 않고
 * 휴대전화 인증 경로가 503을 낸다. <b>솔라피처럼 조용히 물러나는 대체 구현을 두지 않는다</b> —
 * 알림에서는 물러나는 것이 옳지만 인증에서 물러나는 스텁은 아무나 통과시키는 것과 같다.
 *
 * @param apiKey        발급받은 API 키. 어떤 응답·로그에도 원문이 나가지 않는다
 * @param baseUrl       제공자 기본 URL
 * @param withinMinutes 조회 창(분). 코드 TTL 5분보다 넉넉해야 경계에서 문자를 놓치지 않는다
 */
@ConfigurationProperties(prefix = "getit.octomo")
public record OctomoProperties(String apiKey, String baseUrl, int withinMinutes) {

    /**
     * 키가 채워졌는지. {@link Configured}가 이 메서드를 그대로 호출하므로 판정 정의가
     * 하나뿐이다 — {@code @ConditionalOnProperty}는 빈 문자열도 "설정됨"으로 세기 때문에
     * 쓰지 않는다({@code WebPushProperties}가 그 사고를 겪은 선례다).
     */
    public boolean isConfigured() {
        return apiKey != null && !apiKey.isBlank();
    }

    /** 레코드 기본 {@code toString()}은 키를 그대로 찍는다. 우연히 로깅되는 날에도 막는다. */
    @Override
    public String toString() {
        return "OctomoProperties[apiKey=%s, baseUrl=%s, withinMinutes=%d]"
                .formatted(apiKey == null || apiKey.isBlank() ? apiKey : "***", baseUrl, withinMinutes);
    }

    /** {@link OctomoConfig}의 빈 조건. 판정 로직을 여기 다시 쓰지 않는다. */
    static class Configured implements Condition {
        @Override
        public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
            Environment env = context.getEnvironment();
            return new OctomoProperties(
                    env.getProperty("getit.octomo.api-key"), null, 0).isConfigured();
        }
    }
}
```

- [ ] **Step 2: 인터페이스를 쓴다**

`backend/src/main/java/com/getit/account/OctomoClient.java`:

```java
package com.getit.account;

/**
 * OCTOMO 제공자 호출. 계약의 정본은 docs/integrations/octomo-contract.md다.
 *
 * <p>인터페이스를 두는 이유는 테스트다 — 호출 예산이 유한하고(무료 월 10,000건) 통합 테스트가
 * 외부 가용성에 묶이면 안 되므로, 테스트는 이 인터페이스를 스텁으로 갈아 끼운다.
 */
public interface OctomoClient {

    /**
     * 그 번호에서 그 본문의 문자가 조회 창 안에 들어왔는지.
     *
     * @param mobileNum {@code 010}으로 시작하는 11자리 숫자
     * @param text      완전 일치해야 하는 본문 (예: {@code "GETIT 482913"})
     */
    boolean messageExists(String mobileNum, String text);

    /** 본문이 채워진 문자 앱을 여는 QR 코드. {@code data:image/png;base64,...} 형태다. */
    String qrCodeDataUrl(String text);
}
```

- [ ] **Step 3: 오류 두 개를 `PhoneErrors`에 추가한다**

`backend/src/main/java/com/getit/account/PhoneErrors.java`에 메서드 두 개를 더한다(기존 메서드는 이 단계에서 건드리지 않는다):

```java
    /**
     * 제공자 연결·응답 실패. 회원이 할 수 있는 일이 없으므로 429가 아니라 503이다.
     *
     * <p>키·구독 문제(401·403·404)도 여기로 온다 — 설정 결함이며 사용자 잘못이 아니다.
     */
    public static ApiException providerUnavailable() {
        return ApiException.of(HttpStatus.SERVICE_UNAVAILABLE, "PROVIDER_UNAVAILABLE",
                "인증 서비스와 통신할 수 없습니다. 잠시 후 다시 시도해 주세요.");
    }

    /** 제공자의 속도 제한(10초당 100회) 또는 월 호출 한도 초과. 그대로 전달한다. */
    public static ApiException providerRateLimited() {
        return ApiException.of(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED",
                "인증 요청이 몰리고 있습니다. 잠시 후 다시 시도해 주세요.");
    }
```

- [ ] **Step 4: 실패하는 게이트웨이 테스트를 쓴다**

`backend/src/test/java/com/getit/account/OctomoRestClientTest.java`:

```java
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
                        .body("{\\"exists\\":true}"));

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
                        .body("{\\"exists\\":false}"));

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
                .andExpect(content().json("{\\"text\\":\\"GETIT 482913\\"}"))
                .andRespond(withStatus(HttpStatus.CREATED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\\"qrCode\\":\\"data:image/png;base64,AAAA\\"}"));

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
```

- [ ] **Step 5: 실패를 확인한다**

Run: `cd backend && ./gradlew test --tests 'com.getit.account.OctomoRestClientTest'`
Expected: 컴파일 실패 — `OctomoRestClient` 클래스가 없다.

- [ ] **Step 6: 게이트웨이를 구현한다**

`backend/src/main/java/com/getit/account/OctomoRestClient.java`:

```java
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
            Map<String, Object> error = e.getResponseBodyAs(Map.class);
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
```

- [ ] **Step 7: 조건부 빈 설정을 쓴다**

`backend/src/main/java/com/getit/account/OctomoConfig.java`:

```java
package com.getit.account;

import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Conditional;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * 키가 있을 때만 OCTOMO 게이트웨이를 만든다.
 *
 * <p><b>대체 구현을 두지 않는다.</b> 솔라피는 키가 없으면 로그만 남기는 발송기가 남지만, 그건
 * 알림이라 못 보내도 웹 알림함이 원본을 갖고 있기 때문이다. 인증에서 조용히 통과시키는 스텁은
 * 아무나 남의 번호로 가입하게 만든다. 키가 없으면 빈이 없고, 인증 경로는 503을 낸다.
 *
 * <p>조건 판정은 {@code @ConditionalOnProperty}가 아니라 {@link OctomoProperties.Configured}다 —
 * 빈 문자열도 "설정됨"으로 세는 함정을 {@code WebPushProperties}에서 이미 겪었다.
 */
@Configuration
@EnableConfigurationProperties(OctomoProperties.class)
@Conditional(OctomoProperties.Configured.class)
public class OctomoConfig {

    private static final Logger log = LoggerFactory.getLogger(OctomoConfig.class);

    /**
     * 연결·응답 상한. 확인 호출은 사용자가 버튼을 누른 요청 스레드에서 일어나므로 상한이
     * 없으면 그 요청이 그대로 매달린다.
     */
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(3);
    private static final Duration READ_TIMEOUT = Duration.ofSeconds(5);

    @Bean
    public OctomoClient octomoClient(OctomoProperties properties) {
        log.info("OCTOMO 문자 인증을 사용한다. baseUrl={}, withinMinutes={}",
                properties.baseUrl(), properties.withinMinutes());
        return new OctomoRestClient(properties, restClientBuilder());
    }

    /**
     * {@code RestClient.Builder}를 직접 만든다 — 이 프로젝트의 스타터에는 그 빈을 만드는
     * 자동설정이 없다({@code SolapiSmsSenderConfig}가 같은 이유로 같은 일을 한다).
     */
    private static RestClient.Builder restClientBuilder() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(CONNECT_TIMEOUT);
        factory.setReadTimeout(READ_TIMEOUT);
        return RestClient.builder().requestFactory(factory);
    }
}
```

- [ ] **Step 8: 설정 기본값을 넣는다**

`backend/src/main/resources/application.yml`의 `getit:` 블록에서, `sms:` 블록 바로 앞에 넣는다:

```yaml
  # OCTOMO MO 문자 인증. 사용자가 대표번호로 문자를 보내고 서버가 조회해 번호 소유를 확인한다.
  # api-key만 환경 변수로 주입한다 — 비어 있으면 OctomoClient 빈이 만들어지지 않고
  # 인증 경로가 503을 낸다(대체 구현을 두지 않는다. 인증에서 조용히 통과시키면 안 된다).
  # 계약은 docs/integrations/octomo-contract.md다.
  octomo:
    api-key: ${GETIT_OCTOMO_API_KEY:}
    base-url: https://api.octoverse.kr/octomo/v1/public
    # 조회 창(분, 1~60). 코드 TTL 5분보다 넉넉해야 경계에서 문자를 놓치지 않는다.
    within-minutes: 10
```

`backend/.env.example`에 추가한다(실제 키 값은 절대 쓰지 않는다):

```
# ── OCTOMO MO 문자 인증. 휴대전화 인증이 이 키 하나로 켜진다
# 비어 있으면 인증 발급·확인이 503이다. 대체 구현이 없다 — 인증에서 조용히 통과시키지 않는다
# 발급: https://octomo.octoverse.kr/signup/ 회원가입 후 마이페이지
GETIT_OCTOMO_API_KEY=
```

- [ ] **Step 9: 조건부 빈 테스트를 쓴다**

`backend/src/test/java/com/getit/account/OctomoConfigConditionTest.java`:

```java
package com.getit.account;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/**
 * 키 유무에 따라 게이트웨이 빈이 생기는지 고정한다.
 *
 * <p><b>빈 문자열 경우가 이 클래스의 존재 이유다.</b> {@code @ConditionalOnProperty}는 빈
 * 문자열도 "설정됨"으로 세므로, 그걸 썼다면 키 없는 환경에서 빈이 살아나 매 호출이 401을 맞는다.
 */
class OctomoConfigConditionTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of())
            .withUserConfiguration(OctomoConfig.class);

    @Test
    @DisplayName("키가 있으면 게이트웨이 빈이 생긴다")
    void createsClientWhenKeyPresent() {
        runner.withPropertyValues("getit.octomo.api-key=test-key",
                        "getit.octomo.base-url=https://example.test",
                        "getit.octomo.within-minutes=10")
                .run(context -> assertThat(context).hasSingleBean(OctomoClient.class));
    }

    @Test
    @DisplayName("키가 없으면 게이트웨이 빈이 없다")
    void noClientWhenKeyMissing() {
        runner.run(context -> assertThat(context).doesNotHaveBean(OctomoClient.class));
    }

    @Test
    @DisplayName("키가 빈 문자열이어도 게이트웨이 빈이 없다")
    void noClientWhenKeyBlank() {
        runner.withPropertyValues("getit.octomo.api-key=")
                .run(context -> assertThat(context).doesNotHaveBean(OctomoClient.class));
    }
}
```

- [ ] **Step 10: 통과를 확인한다**

Run: `cd backend && ./gradlew test --tests 'com.getit.account.Octomo*'`
Expected: PASS (9 tests)

- [ ] **Step 11: 커밋한다**

```bash
git add backend/src/main/java/com/getit/account/Octomo*.java \
        backend/src/main/java/com/getit/account/PhoneErrors.java \
        backend/src/main/resources/application.yml backend/.env.example \
        backend/src/test/java/com/getit/account/Octomo*.java
git commit -m "feat(account): OCTOMO MO 문자 인증 게이트웨이

조회와 QR 발급 두 엔드포인트를 감싼다. 성공 응답이 200이 아니라 201이라
2xx 전체를 성공으로 받고 본문의 exists만 본다 — 특정 코드를 집으면
제공자가 200으로 바꾸는 날 전부 조용히 실패한다.

키가 없으면 빈을 만들지 않고 인증 경로가 503을 낸다. 솔라피처럼 조용히
물러나는 대체 구현을 두지 않는 것은, 알림과 달리 인증에서 물러나는 스텁이
아무나 통과시키는 것과 같기 때문이다.

조건 판정은 @ConditionalOnProperty가 아니라 Condition 구현체다. 빈
문자열도 존재로 세는 함정을 WebPushProperties에서 이미 겪었고,
OctomoConfigConditionTest가 그 경우를 고정한다."
```

---

## Task 2: 스키마·도메인·엔드포인트 전면 교체

이 태스크는 쪼갤 수 없다. 마이그레이션이 `code_hash`와 `attempt_count`를 지우는 순간 엔티티·저장소·서비스·컨트롤러·DTO·테스트가 함께 움직여야 컴파일과 테스트가 성립한다.

**Files:**
- Create: `backend/src/main/resources/db/migration/V22__octomo_phone_verification.sql`
- Create: `backend/src/main/java/com/getit/account/VerificationPurpose.java`
- Create: `backend/src/main/java/com/getit/account/dto/IssueChannel.java`
- Create: `backend/src/main/java/com/getit/account/dto/PhoneCheckResponse.java`
- Create: `backend/src/test/java/com/getit/account/StubOctomoClient.java`
- Modify: `backend/src/main/java/com/getit/account/PhoneVerification.java`
- Modify: `backend/src/main/java/com/getit/account/PhoneVerificationRepository.java`
- Modify: `backend/src/main/java/com/getit/account/PhoneVerificationService.java`
- Modify: `backend/src/main/java/com/getit/account/PhoneVerificationController.java`
- Modify: `backend/src/main/java/com/getit/account/PhoneErrors.java`
- Modify: `backend/src/main/java/com/getit/account/UserRepository.java`
- Modify: `backend/src/main/java/com/getit/account/dto/PhoneVerificationRequest.java`
- Modify: `backend/src/main/java/com/getit/account/dto/PhoneVerificationResponse.java`
- Modify: `backend/src/main/java/com/getit/common/security/SecurityConfig.java`
- Delete: `backend/src/main/java/com/getit/account/dto/VerifyPhoneRequest.java`
- Delete: `backend/src/main/java/com/getit/account/dto/PhoneVerifiedResponse.java`
- Test: `backend/src/test/java/com/getit/account/PhoneVerificationApiTest.java` (전면 재작성)

**Interfaces:**
- Consumes: `OctomoClient.messageExists(String, String)`, `OctomoClient.qrCodeDataUrl(String)` (Task 1)
- Produces:
  - `enum VerificationPurpose { SIGNUP, CHANGE, PASSWORD_RESET }`
  - `PhoneVerification.issue(Long userId, VerificationPurpose purpose, String phoneNumber, String code, Instant expiresAt)`
  - `PhoneVerification` 조회자: `getPurpose()`, `getCode()`, `getVerifiedAt()`, `getCheckCount()`, `isVerified()`, `isConsumed()`, `isExpired(Instant)`
  - `PhoneVerification` 변경자: `markVerified(Instant)`, `consume(Instant)`, `recordCheck()`
  - `PhoneVerificationRepository.findByPhoneNumberAndPurposeAndConsumedAtIsNull(String, VerificationPurpose)`
  - `PhoneVerificationRepository.countByPhoneNumberAndCreatedAtAfter(String, Instant)`
  - `PhoneVerificationService.request(PhoneVerificationRequest)` → `PhoneVerificationResponse`
  - `PhoneVerificationService.check(Long)` → `PhoneCheckResponse`
  - `PhoneErrors.notVerified()` → 409 `PHONE_NOT_VERIFIED`
  - `UserRepository.existsByPhoneNumberAndPhoneVerifiedAtIsNotNull(String)`
  - 상수: `PhoneVerificationService.CODE_PREFIX = "GETIT "`, `SEND_TO = "1666-3538"`

- [ ] **Step 1: 마이그레이션을 쓴다**

`backend/src/main/resources/db/migration/V22__octomo_phone_verification.sql`:

```sql
-- 휴대전화 인증을 MT(서버 발송)에서 MO(사용자 발신 + 서버 조회)로 바꾼다.
-- 설계: docs/superpowers/specs/2026-09-10-octomo-phone-auth-design.md
--
-- 기존 행을 먼저 지운다. code가 NOT NULL인데 기존 행에는 채울 값이 없다 —
-- 예전 스키마는 해시만 저장했고 원문은 어디에도 남아 있지 않다. 운영에 인증
-- 이력이 없고 개발 데이터뿐이라 잃는 것이 없다.
DELETE FROM phone_verification;

ALTER TABLE phone_verification
  -- 가입과 비밀번호 찾기는 로그인 전 경로라 회원이 특정되지 않는다. CHANGE에서만 채운다.
  MODIFY COLUMN user_id BIGINT NULL,
  -- SIGNUP | CHANGE | PASSWORD_RESET
  ADD COLUMN purpose VARCHAR(20) NOT NULL AFTER user_id,
  -- 코드 원문. MO에서 코드는 화면에 표시되고 QR에 담기므로 비밀이 아니며,
  -- 조회 API의 text로 넘겨야 하므로 해시로는 아무것도 할 수 없다.
  ADD COLUMN code VARCHAR(30) NOT NULL AFTER phone_number,
  -- 소유 확인이 성립한 시각. 가입·재설정 티켓의 수명 기준이 된다.
  ADD COLUMN verified_at DATETIME(6) NULL AFTER expires_at,
  -- OCTOMO 조회 횟수. 무료 플랜 월 10,000 호출을 서버가 지킨다.
  ADD COLUMN check_count INT NOT NULL DEFAULT 0 AFTER verified_at,
  DROP COLUMN code_hash,
  -- 사용자가 코드를 제출하는 단계가 없으므로 실패 시도라는 개념이 존재하지 않는다.
  DROP COLUMN attempt_count,
  -- 발급 속도 제한과 계정 찾기가 번호로 조회한다(로그인 전이라 회원을 모른다).
  ADD INDEX ix_phone_verification_phone (phone_number, created_at);
```

- [ ] **Step 2: 목적 열거형을 쓴다**

`backend/src/main/java/com/getit/account/VerificationPurpose.java`:

```java
package com.getit.account;

/**
 * 휴대전화 인증의 목적. 허용값의 정본은 docs/erd/getit-erd.md §3.2다.
 *
 * <p>세 목적이 같은 테이블과 같은 두 엔드포인트를 공유한다. 갈리는 것은 누구를 위해
 * 발급하는가({@code user_id}를 채우는지)와 성립한 뒤 무엇을 하는가뿐이다.
 */
public enum VerificationPurpose {

    /** 가입 전. {@code user_id}가 없다. 성립하면 회원가입 요청이 이 건을 소진한다. */
    SIGNUP,

    /** 로그인한 회원의 번호 교체. {@code user_id}가 있고, 성립하는 즉시 회원 정보가 바뀐다. */
    CHANGE,

    /** 비밀번호 찾기. {@code user_id}가 없다. 성립하면 재설정 요청이 이 건을 소진한다(S15P21B105-119). */
    PASSWORD_RESET
}
```

- [ ] **Step 3: 발급 채널 열거형을 쓴다**

`backend/src/main/java/com/getit/account/dto/IssueChannel.java`:

```java
package com.getit.account.dto;

/**
 * 인증 발급 요청이 어느 화면에서 왔는가.
 *
 * <p>QR 발급도 제공자 호출 예산을 쓰므로 필요한 쪽에서만 요청한다. 모바일은 {@code sms:} URI를
 * 그냥 누르면 되고 그 문자열은 서버가 조립하므로 호출이 필요 없다.
 */
public enum IssueChannel {

    /** 기본값. {@code sms:} URI만 내려간다. */
    MOBILE,

    /** 폰으로 스캔할 QR이 필요하다. */
    PC
}
```

- [ ] **Step 4: 엔티티를 고친다**

`backend/src/main/java/com/getit/account/PhoneVerification.java`를 통째로 아래로 바꾼다:

```java
package com.getit.account;

import com.getit.common.jpa.BaseCreatedAtEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 휴대전화 인증 시도 1건. 스키마 정본은 docs/erd/getit-erd.md §3.20이다.
 *
 * <h2>코드 원문을 저장한다</h2>
 *
 * <p>MO 방식에서 증명하는 것은 "코드를 안다"가 아니라 <b>"그 번호에서 발신했다"</b>이다.
 * 코드는 화면에 그대로 표시되고 QR에 담기므로 비밀이 아니며, 제공자 조회 API에
 * {@code text}로 넘겨야 하므로 해시로는 아무것도 할 수 없다. 같은 이유로 시도 횟수 제한이
 * 없다 — 사용자가 코드를 제출하는 단계 자체가 없어 추측할 대상이 존재하지 않는다.
 *
 * <p>{@code consumed_at}이 채워지는 경로는 넷이다 — 번호 교체 완료, 가입 완료, 비밀번호
 * 재설정 완료, 그리고 같은 번호·같은 목적으로 새 발급을 요청해 이전 건이 밀려나는 경우.
 */
@Entity
@Table(name = "phone_verification")
public class PhoneVerification extends BaseCreatedAtEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** {@code CHANGE}에서만 채운다. 가입과 비밀번호 찾기는 로그인 전이라 회원을 모른다. */
    @Column(name = "user_id")
    private Long userId;

    @Enumerated(EnumType.STRING)
    @Column(name = "purpose", nullable = false, length = 20)
    private VerificationPurpose purpose;

    @Column(name = "phone_number", nullable = false, length = 20)
    private String phoneNumber;

    /** 사용자가 문자로 보낼 본문 전체. 접두사를 포함한다(예: {@code "GETIT 482913"}). */
    @Column(name = "code", nullable = false, length = 30)
    private String code;

    /** 발급 후 5분. */
    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    /** 소유 확인이 성립한 시각. NULL이면 아직 문자가 도착하지 않았다. */
    @Column(name = "verified_at")
    private Instant verifiedAt;

    /** 제공자 조회 횟수. 호출 예산을 서버가 지킨다. */
    @Column(name = "check_count", nullable = false)
    private int checkCount;

    @Column(name = "consumed_at")
    private Instant consumedAt;

    protected PhoneVerification() {
    }

    private PhoneVerification(
            Long userId, VerificationPurpose purpose, String phoneNumber, String code,
            Instant expiresAt) {
        this.userId = userId;
        this.purpose = purpose;
        this.phoneNumber = phoneNumber;
        this.code = code;
        this.expiresAt = expiresAt;
    }

    public static PhoneVerification issue(
            Long userId, VerificationPurpose purpose, String phoneNumber, String code,
            Instant expiresAt) {
        return new PhoneVerification(userId, purpose, phoneNumber, code, expiresAt);
    }

    /** 소유 확인 성립. 이미 성립한 건에 다시 부르면 처음 시각을 유지한다. */
    public void markVerified(Instant at) {
        if (verifiedAt == null) {
            verifiedAt = at;
        }
    }

    /** 소진한다. 네 경로가 모두 이 한 값을 쓴다. */
    public void consume(Instant at) {
        if (consumedAt == null) {
            consumedAt = at;
        }
    }

    /** 조회 1회를 센다. 증가한 뒤의 값을 돌려준다. */
    public int recordCheck() {
        return ++checkCount;
    }

    public boolean isVerified() {
        return verifiedAt != null;
    }

    public boolean isConsumed() {
        return consumedAt != null;
    }

    public boolean isExpired(Instant at) {
        return !expiresAt.isAfter(at);
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public VerificationPurpose getPurpose() {
        return purpose;
    }

    public String getPhoneNumber() {
        return phoneNumber;
    }

    public String getCode() {
        return code;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public Instant getVerifiedAt() {
        return verifiedAt;
    }

    public int getCheckCount() {
        return checkCount;
    }
}
```

- [ ] **Step 5: 저장소를 고친다**

`backend/src/main/java/com/getit/account/PhoneVerificationRepository.java`를 통째로 아래로 바꾼다:

```java
package com.getit.account;

import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

/**
 * {@code phone_verification} 저장소.
 *
 * <p>조회 기준이 회원이 아니라 <b>번호</b>다. 가입과 비밀번호 찾기가 로그인 전 경로라
 * 회원을 모르기 때문이다.
 */
public interface PhoneVerificationRepository extends JpaRepository<PhoneVerification, Long> {

    /** 같은 번호·같은 목적으로 아직 살아 있는 건. 새로 발급할 때 전부 밀어낸다. */
    List<PhoneVerification> findByPhoneNumberAndPurposeAndConsumedAtIsNull(
            String phoneNumber, VerificationPurpose purpose);

    /** 그 번호가 {@code since} 이후에 발급받은 건수. 발급 남용 차단에 쓴다. */
    long countByPhoneNumberAndCreatedAtAfter(String phoneNumber, Instant since);
}
```

- [ ] **Step 6: `UserRepository`에 조회를 하나 더한다**

`backend/src/main/java/com/getit/account/UserRepository.java`의 기존
`existsByPhoneNumberAndPhoneVerifiedAtIsNotNullAndIdNot` 바로 아래에 넣는다:

```java
    /**
     * 그 번호를 인증한 회원이 있는가. 가입은 아직 회원이 없어 {@code IdNot} 변형을 쓸 수 없다.
     *
     * <p>유일성은 DB 유니크 제약이 아니라 애플리케이션이 강제한다({@code ACC-PHONE-003}).
     */
    boolean existsByPhoneNumberAndPhoneVerifiedAtIsNotNull(String phoneNumber);
```

- [ ] **Step 7: DTO 셋을 정리한다**

`backend/src/main/java/com/getit/account/dto/PhoneVerificationRequest.java`:

```java
package com.getit.account.dto;

import com.getit.account.VerificationPurpose;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 인증 발급 요청. 검증 규칙의 정본은 docs/api/account-api.md §3이다.
 *
 * <p><b>번호 형식이 예전보다 좁다.</b> OCTOMO가 {@code 010}으로 시작하는 11자리 숫자만
 * 받으므로 그 형식만 통과시킨다 — 여기서 걸러 두면 제공자가 400을 돌려주는 상황이 생기지 않는다.
 *
 * @param channel {@code null}이면 {@link IssueChannel#MOBILE}로 본다. QR은 {@code PC}에만 발급한다
 */
public record PhoneVerificationRequest(
        @NotBlank @Pattern(regexp = "010\\d{8}",
                message = "휴대전화번호는 010으로 시작하는 숫자 11자리입니다.")
        String phoneNumber,
        @NotNull VerificationPurpose purpose,
        IssueChannel channel) {

    public IssueChannel channelOrDefault() {
        return channel == null ? IssueChannel.MOBILE : channel;
    }
}
```

`backend/src/main/java/com/getit/account/dto/PhoneVerificationResponse.java`:

```java
package com.getit.account.dto;

import com.getit.account.PhoneVerification;
import com.getit.common.time.Kst;
import java.time.OffsetDateTime;

/**
 * 인증 발급의 응답. 형태의 정본은 docs/api/account-api.md §3이다.
 *
 * <p><b>코드가 응답에 들어 있다.</b> MO 방식에서 코드는 사용자가 문자로 보내야 하는 값이므로
 * 화면에 표시해야 한다 — 비밀이 아니다. 증명하는 것은 코드를 아는 것이 아니라 그 번호에서
 * 발신했다는 사실이다.
 *
 * @param sendTo  사용자가 문자를 보낼 번호
 * @param smsUri  모바일에서 누르면 본문이 채워진 문자 앱이 열린다
 * @param qrCode  PC에서 폰으로 스캔할 QR. 모바일 요청에는 {@code null}이다
 */
public record PhoneVerificationResponse(
        Long id, String code, String sendTo, String smsUri, String qrCode,
        OffsetDateTime expiresAt) {

    public static PhoneVerificationResponse of(
            PhoneVerification verification, String sendTo, String smsUri, String qrCode) {
        return new PhoneVerificationResponse(
                verification.getId(),
                verification.getCode(),
                sendTo,
                smsUri,
                qrCode,
                Kst.at(verification.getExpiresAt()));
    }
}
```

`backend/src/main/java/com/getit/account/dto/PhoneCheckResponse.java` (신설):

```java
package com.getit.account.dto;

import com.getit.account.PhoneVerification;
import com.getit.common.time.Kst;
import java.time.OffsetDateTime;

/**
 * 인증 확인의 응답. 형태의 정본은 docs/api/account-api.md §3이다.
 *
 * <p>{@code verified = false}는 오류가 아니다 — 사용자가 문자를 보내기 전에 눌렀거나 아직
 * 도착하지 않았을 뿐이며, 다시 누르면 된다. 이걸 409로 만들면 정상 흐름에서 오류 화면이 뜬다.
 */
public record PhoneCheckResponse(boolean verified, OffsetDateTime expiresAt) {

    public static PhoneCheckResponse of(PhoneVerification verification) {
        return new PhoneCheckResponse(
                verification.isVerified(), Kst.at(verification.getExpiresAt()));
    }
}
```

두 파일을 지운다:

```bash
rm backend/src/main/java/com/getit/account/dto/VerifyPhoneRequest.java
rm backend/src/main/java/com/getit/account/dto/PhoneVerifiedResponse.java
```

- [ ] **Step 8: `PhoneErrors`를 정리한다**

`codeMismatch()`와 `codeMalformed()`를 지운다(코드를 제출하는 단계가 없어졌다). `codeExpired()`의 문구에서 "3분"을 지운다. 그리고 아래를 추가한다:

```java
    /** 아직 소유가 확인되지 않은 인증 건으로 가입·재설정을 시도했다. */
    public static ApiException notVerified() {
        return ApiException.of(HttpStatus.CONFLICT, "PHONE_NOT_VERIFIED",
                "휴대전화 인증이 완료되지 않았습니다.");
    }

    /** 인증 건당 확인 호출 상한 초과. 제공자 호출 예산을 서버가 지킨다. */
    public static ApiException tooManyChecks() {
        return ApiException.of(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED",
                "확인 요청이 너무 잦습니다. 새 코드를 요청해 주세요.");
    }
```

기존 `tooManyRequests(Duration)`와 `phoneNumberTaken()`, `verificationNotFound()`, `codeDiscarded()`는 그대로 쓴다.

- [ ] **Step 9: 서비스를 재작성한다**

`backend/src/main/java/com/getit/account/PhoneVerificationService.java`를 통째로 아래로 바꾼다:

```java
package com.getit.account;

import com.getit.account.dto.IssueChannel;
import com.getit.account.dto.PhoneCheckResponse;
import com.getit.account.dto.PhoneVerificationRequest;
import com.getit.account.dto.PhoneVerificationResponse;
import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.security.CurrentUserProvider;
import com.getit.common.time.Kst;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 휴대전화 인증. 계약의 정본은 docs/api/account-api.md §3이고 규범 문장은
 * {@code ACC-PHONE-001~005}다.
 *
 * <h2>방향이 반대다</h2>
 *
 * <p>서버가 코드를 보내는 것이 아니라 <b>사용자가 대표번호로 문자를 보내고 서버가 조회한다.</b>
 * 그래서 발송도, 커밋 후 외부 호출도, 코드 대조도 없다. 발급은 순수한 DB 쓰기이고, 확인은
 * 사용자가 버튼을 누른 시점의 단발 조회다.
 *
 * <h2>폴링을 만들지 않는다</h2>
 *
 * <p>무료 플랜이 월 10,000 호출이라 3초 간격 폴링은 인증 한 건이 최대 100호출을 먹는다. 확인은
 * 사용자가 누를 때만 일어나고, 그마저 인증 건당 {@link #MAX_CHECKS}회로 제한한다.
 */
@Service
public class PhoneVerificationService {

    /** 사용자가 문자를 보낼 번호. OCTOMO 고객 전체가 공유하는 대표번호다. */
    public static final String SEND_TO = "1666-3538";

    /**
     * 본문 접두사.
     *
     * <p>대표번호를 모든 고객사가 공유하고 본문은 완전 일치로 대조되므로, 숫자만 보내면 같은
     * 시간대 다른 서비스의 코드와 겹쳐 오인증이 될 수 있다. 사용자가 손으로 입력하지 않으므로
     * (QR과 {@code sms:} URI가 채운다) 길이는 부담이 아니다.
     */
    public static final String CODE_PREFIX = "GETIT ";

    /** 인증 건당 제공자 조회 상한. 월 호출 예산을 서버가 지킨다. */
    static final int MAX_CHECKS = 10;

    private static final int CODE_LENGTH = 6;
    private static final Duration CODE_TTL = Duration.ofMinutes(5);
    private static final Duration REQUEST_WINDOW = Duration.ofMinutes(3);
    private static final int MAX_REQUESTS_PER_WINDOW = 3;

    private final PhoneVerificationRepository verificationRepository;
    private final UserRepository userRepository;
    private final CurrentUserProvider currentUserProvider;
    private final ObjectProvider<OctomoClient> octomoClient;
    private final SecureRandom random = new SecureRandom();

    public PhoneVerificationService(
            PhoneVerificationRepository verificationRepository,
            UserRepository userRepository,
            CurrentUserProvider currentUserProvider,
            ObjectProvider<OctomoClient> octomoClient) {
        this.verificationRepository = verificationRepository;
        this.userRepository = userRepository;
        this.currentUserProvider = currentUserProvider;
        this.octomoClient = octomoClient;
    }

    /**
     * 발급. 같은 번호·같은 목적의 이전 미소진 건은 이 요청으로 밀려난다 — 살아 있는 건은
     * 항상 최대 1개다.
     *
     * <p><b>{@code PASSWORD_RESET}은 번호 선점 여부를 보지 않는다.</b> 여기서 409를 내면 그
     * 번호로 가입한 계정이 있는지가 드러난다. 계정 존재는 소유를 증명한 뒤에야 알려 준다.
     */
    @Transactional
    public PhoneVerificationResponse request(PhoneVerificationRequest request) {
        VerificationPurpose purpose = request.purpose();
        String phoneNumber = request.phoneNumber();
        Long userId = purpose == VerificationPurpose.CHANGE
                ? currentUserProvider.requireUserId()
                : null;

        if (purpose == VerificationPurpose.SIGNUP
                && userRepository.existsByPhoneNumberAndPhoneVerifiedAtIsNotNull(phoneNumber)) {
            throw PhoneErrors.phoneNumberTaken();
        }
        if (purpose == VerificationPurpose.CHANGE) {
            requireNotTakenByOthers(phoneNumber, userId);
        }

        Instant now = Kst.now();
        if (verificationRepository.countByPhoneNumberAndCreatedAtAfter(
                phoneNumber, now.minus(REQUEST_WINDOW)) >= MAX_REQUESTS_PER_WINDOW) {
            throw PhoneErrors.tooManyRequests(REQUEST_WINDOW);
        }

        List<PhoneVerification> previous = verificationRepository
                .findByPhoneNumberAndPurposeAndConsumedAtIsNull(phoneNumber, purpose);
        previous.forEach(verification -> verification.consume(now));

        String code = CODE_PREFIX + randomDigits();
        PhoneVerification issued = verificationRepository.save(PhoneVerification.issue(
                userId, purpose, phoneNumber, code, now.plus(CODE_TTL)));

        String qrCode = request.channelOrDefault() == IssueChannel.PC
                ? provider().qrCodeDataUrl(code)
                : null;
        return PhoneVerificationResponse.of(issued, SEND_TO, smsUri(code), qrCode);
    }

    /**
     * 확인. 사용자가 문자를 보낸 뒤 버튼을 누를 때 호출되며, 그때 제공자를 한 번 조회한다.
     *
     * <p>이미 성립한 건에 다시 부르면 조회 없이 {@code verified = true}를 돌려준다 — 화면이
     * 새로고침되는 경우가 있고, 그때마다 호출 예산을 쓸 이유가 없다.
     */
    @Transactional
    public PhoneCheckResponse check(Long verificationId) {
        PhoneVerification verification = verificationRepository.findById(verificationId)
                .orElseThrow(PhoneErrors::verificationNotFound);

        if (verification.isVerified()) {
            return PhoneCheckResponse.of(verification);
        }
        if (verification.isConsumed()) {
            throw PhoneErrors.codeDiscarded();
        }
        Instant now = Kst.now();
        if (verification.isExpired(now)) {
            throw PhoneErrors.codeExpired();
        }
        if (verification.getCheckCount() >= MAX_CHECKS) {
            throw PhoneErrors.tooManyChecks();
        }
        verification.recordCheck();

        if (!provider().messageExists(verification.getPhoneNumber(), verification.getCode())) {
            return PhoneCheckResponse.of(verification);
        }
        verification.markVerified(now);

        // CHANGE는 여기서 흐름이 끝난다. 나머지 둘은 가입·재설정 요청이 소진한다.
        if (verification.getPurpose() == VerificationPurpose.CHANGE) {
            completeChange(verification, now);
        }
        return PhoneCheckResponse.of(verification);
    }

    /**
     * 번호 교체 마무리. 소진과 회원 갱신이 한 트랜잭션 안에 있어야 한다({@code ACC-PHONE-003}).
     *
     * <p>성립 직전에 다른 계정이 같은 번호를 인증했다면 409이고 회원 정보를 쓰지 않는다.
     */
    private void completeChange(PhoneVerification verification, Instant now) {
        Long userId = verification.getUserId();
        requireNotTakenByOthers(verification.getPhoneNumber(), userId);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.of(ErrorCode.UNAUTHENTICATED));
        verification.consume(now);
        user.verifyPhone(verification.getPhoneNumber(), now);
    }

    /**
     * 게이트웨이. 키가 없는 환경에서는 빈이 없고 503이다 — 조용히 통과시키는 대체 구현을
     * 두지 않는다({@link OctomoConfig}).
     */
    private OctomoClient provider() {
        return Optional.ofNullable(octomoClient.getIfAvailable())
                .orElseThrow(PhoneErrors::providerUnavailable);
    }

    private void requireNotTakenByOthers(String phoneNumber, Long userId) {
        if (userRepository.existsByPhoneNumberAndPhoneVerifiedAtIsNotNullAndIdNot(
                phoneNumber, userId)) {
            throw PhoneErrors.phoneNumberTaken();
        }
    }

    /** 6자리 숫자. 앞자리 0도 나온다 — 문자열이므로 잃지 않는다. */
    private String randomDigits() {
        StringBuilder digits = new StringBuilder(CODE_LENGTH);
        for (int i = 0; i < CODE_LENGTH; i++) {
            digits.append(random.nextInt(10));
        }
        return digits.toString();
    }

    /** 모바일에서 누르면 본문이 채워진 문자 앱이 열린다. 제공자 호출이 필요 없다. */
    private static String smsUri(String code) {
        return "sms:" + SEND_TO + "?body=" + URLEncoder.encode(code, StandardCharsets.UTF_8);
    }
}
```

- [ ] **Step 10: 컨트롤러를 고친다**

`backend/src/main/java/com/getit/account/PhoneVerificationController.java`를 통째로 아래로 바꾼다:

```java
package com.getit.account;

import com.getit.account.dto.PhoneCheckResponse;
import com.getit.account.dto.PhoneVerificationRequest;
import com.getit.account.dto.PhoneVerificationResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 휴대전화 인증. 계약의 정본은 docs/api/account-api.md §3다.
 *
 * <p><b>두 경로 모두 토큰을 요구하지 않는다.</b> 가입과 비밀번호 찾기는 로그인 전에 부르는
 * 경로이기 때문이다. {@code purpose = CHANGE}일 때만 서비스가 토큰을 요구한다.
 *
 * <p>발급 응답에 코드가 들어 있다. MO 방식에서 코드는 사용자가 문자로 보내야 하는 값이라
 * 화면에 표시해야 하며, 비밀이 아니다.
 */
@RestController
@RequestMapping("/api/phone-verifications")
@Tag(name = "휴대전화 인증", description = "인증 코드 발급과 소유 확인")
public class PhoneVerificationController {

    private final PhoneVerificationService phoneVerificationService;

    public PhoneVerificationController(PhoneVerificationService phoneVerificationService) {
        this.phoneVerificationService = phoneVerificationService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "인증 발급",
            description = "사용자가 문자로 보낼 코드를 발급합니다. 같은 번호·같은 목적의 이전 코드는 밀려납니다.")
    public PhoneVerificationResponse request(@Valid @RequestBody PhoneVerificationRequest request) {
        return phoneVerificationService.request(request);
    }

    @PostMapping("/{phoneVerificationId}/check")
    @Operation(summary = "인증 확인",
            description = "사용자가 문자를 보낸 뒤 누릅니다. 아직 도착하지 않았으면 verified=false로 200입니다.")
    public PhoneCheckResponse check(@PathVariable Long phoneVerificationId) {
        return phoneVerificationService.check(phoneVerificationId);
    }
}
```

- [ ] **Step 11: 두 경로를 공개 POST에 넣는다**

`backend/src/main/java/com/getit/common/security/SecurityConfig.java`의 `PUBLIC_POST` 배열을 아래로 바꾸고 주석도 함께 고친다:

```java
    /**
     * 토큰을 요구하지 않는 POST 경로. account-api.md §2·§3이 정본이다.
     *
     * <p>갱신과 로그아웃이 여기 있는 이유는 같다 — 둘 다 액세스 토큰이 이미 만료된 상태에서
     * 부르는 경로이고, 대상 세션은 본문의 리프레시 토큰이 특정한다(§2 refresh·logout).
     *
     * <p>휴대전화 인증 두 경로도 여기 있다. 가입과 비밀번호 찾기가 로그인 전에 인증을 받기
     * 때문이다. {@code purpose = CHANGE}일 때만 {@code PhoneVerificationService}가 토큰을
     * 요구한다 — 인가 판정이 경로가 아니라 목적에 달려 있어 필터로는 나눌 수 없다.
     */
    private static final String[] PUBLIC_POST = {
            "/api/auth/signup",
            "/api/auth/login",
            "/api/auth/refresh",
            "/api/auth/logout",
            "/api/phone-verifications",
            "/api/phone-verifications/*/check"
    };
```

- [ ] **Step 12: 통합 테스트용 스텁을 쓴다**

`backend/src/test/java/com/getit/account/StubOctomoClient.java`:

```java
package com.getit.account;

import java.util.HashSet;
import java.util.Set;

/**
 * 통합 테스트용 OCTOMO 대역.
 *
 * <p>실제 제공자를 부르지 않는다 — 호출 예산이 유한하고(무료 월 10,000건) 테스트가 외부
 * 가용성에 묶이면 안 된다. {@link #deliver}로 "사용자가 문자를 보냈다"를 흉내 낸다.
 */
public class StubOctomoClient implements OctomoClient {

    private final Set<String> delivered = new HashSet<>();
    private int existsCalls;

    /** 그 번호에서 그 본문의 문자가 도착했다고 친다. */
    public void deliver(String mobileNum, String text) {
        delivered.add(mobileNum + "|" + text);
    }

    public int existsCalls() {
        return existsCalls;
    }

    public void reset() {
        delivered.clear();
        existsCalls = 0;
    }

    @Override
    public boolean messageExists(String mobileNum, String text) {
        existsCalls++;
        return delivered.contains(mobileNum + "|" + text);
    }

    @Override
    public String qrCodeDataUrl(String text) {
        return "data:image/png;base64,STUB";
    }
}
```

- [ ] **Step 13: API 테스트를 재작성한다**

`backend/src/test/java/com/getit/account/PhoneVerificationApiTest.java`를 통째로 아래로 바꾼다. 기존 파일의 통합 테스트 기반 클래스·어노테이션 조합은 같은 패키지의 `AuthApiTest`가 쓰는 것을 그대로 따른다(그 파일을 먼저 열어 `@SpringBootTest`·`@AutoConfigureMockMvc`·`@ActiveProfiles`·DB 정리 방식을 확인하고 동일하게 맞춘다).

```java
package com.getit.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.getit.TestcontainersConfiguration;
import com.getit.account.dto.IssueChannel;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/**
 * 휴대전화 인증 두 엔드포인트의 계약. 정본은 docs/api/account-api.md §3이다.
 *
 * <p>제공자는 스텁이다 — 무료 플랜의 호출 예산이 유한하고 테스트가 외부 가용성에 묶이면
 * 안 된다. {@code getit.octomo.api-key}가 비어 있어 {@code OctomoConfig}는 꺼져 있고,
 * 컨텍스트에 남는 {@link OctomoClient}는 이 스텁 하나뿐이다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({TestcontainersConfiguration.class, PhoneVerificationApiTest.StubConfig.class})
@TestPropertySource(properties = "getit.scheduling.enabled=false")
class PhoneVerificationApiTest {

    @TestConfiguration
    static class StubConfig {
        @Bean
        OctomoClient octomoClient() {
            return new StubOctomoClient();
        }
    }

    private static final String PHONE = "01012345678";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private OctomoClient octomoClient;
    @Autowired
    private PhoneVerificationRepository verificationRepository;

    private StubOctomoClient stub() {
        return (StubOctomoClient) octomoClient;
    }

    @BeforeEach
    void resetStub() {
        stub().reset();
    }

    private String issue(String phone, VerificationPurpose purpose, IssueChannel channel)
            throws Exception {
        String channelField = channel == null ? "" : ",\"channel\":\"%s\"".formatted(channel.name());
        return mockMvc.perform(post("/api/phone-verifications")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"phoneNumber":"%s","purpose":"%s"%s}"""
                                .formatted(phone, purpose.name(), channelField)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
    }

    @Test
    @DisplayName("발급은 토큰 없이도 되고 응답에 코드와 sms: URI가 들어 있다")
    void issuesWithoutToken() throws Exception {
        String body = issue(PHONE, VerificationPurpose.SIGNUP, IssueChannel.MOBILE);

        assertThat(body).contains("\\"sendTo\\":\\"1666-3538\\"");
        assertThat((String) JsonPath.read(body, "$.code"))
                .startsWith("GETIT ")
                .hasSize(12);
        assertThat((String) JsonPath.read(body, "$.smsUri"))
                .startsWith("sms:1666-3538?body=GETIT");
        assertThat(body).contains("\\"qrCode\\":null");
    }

    @Test
    @DisplayName("PC 채널에만 QR을 발급한다 — QR도 호출 예산을 쓴다")
    void issuesQrOnlyForPc() throws Exception {
        String body = issue(PHONE, VerificationPurpose.SIGNUP, IssueChannel.PC);

        assertThat((String) JsonPath.read(body, "$.qrCode"))
                .startsWith("data:image/png;base64,");
    }

    @Test
    @DisplayName("문자가 도착하기 전 확인은 오류가 아니라 verified=false다")
    void checkBeforeDeliveryIsNotAnError() throws Exception {
        String body = issue(PHONE, VerificationPurpose.SIGNUP, null);
        long id = ((Number) JsonPath.read(body, "$.id")).longValue();

        mockMvc.perform(post("/api/phone-verifications/" + id + "/check"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(false));
    }

    @Test
    @DisplayName("문자가 도착하면 확인이 성립한다")
    void checkSucceedsAfterDelivery() throws Exception {
        String body = issue(PHONE, VerificationPurpose.SIGNUP, null);
        long id = ((Number) JsonPath.read(body, "$.id")).longValue();
        stub().deliver(PHONE, JsonPath.read(body, "$.code"));

        mockMvc.perform(post("/api/phone-verifications/" + id + "/check"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true));

        assertThat(verificationRepository.findById(id).orElseThrow().isVerified()).isTrue();
    }

    @Test
    @DisplayName("이미 성립한 건을 다시 확인해도 제공자를 부르지 않는다")
    void reCheckDoesNotCallProvider() throws Exception {
        String body = issue(PHONE, VerificationPurpose.SIGNUP, null);
        long id = ((Number) JsonPath.read(body, "$.id")).longValue();
        stub().deliver(PHONE, JsonPath.read(body, "$.code"));

        mockMvc.perform(post("/api/phone-verifications/" + id + "/check"))
                .andExpect(status().isOk());
        int callsAfterFirst = stub().existsCalls();

        mockMvc.perform(post("/api/phone-verifications/" + id + "/check"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true));

        assertThat(stub().existsCalls()).isEqualTo(callsAfterFirst);
    }

    @Test
    @DisplayName("확인 상한을 넘기면 429다 — 제공자 호출 예산을 서버가 지킨다")
    void checkIsCapped() throws Exception {
        String body = issue(PHONE, VerificationPurpose.SIGNUP, null);
        long id = ((Number) JsonPath.read(body, "$.id")).longValue();

        for (int i = 0; i < PhoneVerificationService.MAX_CHECKS; i++) {
            mockMvc.perform(post("/api/phone-verifications/" + id + "/check"))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(post("/api/phone-verifications/" + id + "/check"))
                .andExpect(status().isTooManyRequests());

        assertThat(stub().existsCalls()).isEqualTo(PhoneVerificationService.MAX_CHECKS);
    }

    @Test
    @DisplayName("같은 번호로 3분에 4번째 발급은 429다")
    void issueIsRateLimitedPerPhoneNumber() throws Exception {
        issue(PHONE, VerificationPurpose.SIGNUP, null);
        issue(PHONE, VerificationPurpose.SIGNUP, null);
        issue(PHONE, VerificationPurpose.SIGNUP, null);

        mockMvc.perform(post("/api/phone-verifications")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"phoneNumber":"01012345678","purpose":"SIGNUP"}"""))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    @DisplayName("새 발급은 같은 번호·같은 목적의 이전 건을 밀어낸다")
    void newIssueSupersedesPrevious() throws Exception {
        String first = issue(PHONE, VerificationPurpose.SIGNUP, null);
        long firstId = ((Number) JsonPath.read(first, "$.id")).longValue();
        String second = issue(PHONE, VerificationPurpose.SIGNUP, null);
        stub().deliver(PHONE, JsonPath.read(first, "$.code"));

        mockMvc.perform(post("/api/phone-verifications/" + firstId + "/check"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PHONE_CODE_DISCARDED"));

        assertThat(((Number) JsonPath.read(second, "$.id")).longValue()).isNotEqualTo(firstId);
    }

    @Test
    @DisplayName("010으로 시작하지 않는 번호는 422다 — 제공자가 그 형식만 받는다")
    void rejectsNonMobileNumber() throws Exception {
        mockMvc.perform(post("/api/phone-verifications")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"phoneNumber":"0212345678","purpose":"SIGNUP"}"""))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    @DisplayName("purpose가 없으면 422다")
    void rejectsMissingPurpose() throws Exception {
        mockMvc.perform(post("/api/phone-verifications")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\\"phoneNumber\\":\\"01012345678\\"}"))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    @DisplayName("PASSWORD_RESET 발급은 계정 존재 여부를 흘리지 않는다")
    void passwordResetIssueDoesNotLeakAccountExistence() throws Exception {
        // 가입된 계정이 없는 번호로 요청해도 정상 201이다.
        mockMvc.perform(post("/api/phone-verifications")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"phoneNumber":"01099998888","purpose":"PASSWORD_RESET"}"""))
                .andExpect(status().isCreated());
    }

    @Test
    @DisplayName("CHANGE 발급은 토큰이 없으면 401이다")
    void changeRequiresToken() throws Exception {
        mockMvc.perform(post("/api/phone-verifications")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"phoneNumber":"01012345678","purpose":"CHANGE"}"""))
                .andExpect(status().isUnauthorized());
    }
}
```

- [ ] **Step 14: 테스트를 돌린다**

Run: `cd backend && ./gradlew test --tests 'com.getit.account.PhoneVerificationApiTest'`
Expected: PASS (12 tests). 실패하면 기반 클래스·프로필 설정을 `AuthApiTest`와 맞춘다.

- [ ] **Step 15: 전체 테스트를 돌린다**

Run: `cd backend && ./gradlew test`
Expected: `SolapiSmsSenderContextTest`·`AuthApiTest`를 제외하면 통과. 이 두 개는 Task 3·4에서 정리한다. 그 밖의 실패가 있으면 그것부터 고친다.

- [ ] **Step 16: 커밋한다**

```bash
git add backend/src/main/resources/db/migration/V22__octomo_phone_verification.sql \
        backend/src/main/java/com/getit/account/ \
        backend/src/main/java/com/getit/common/security/SecurityConfig.java \
        backend/src/test/java/com/getit/account/
git commit -m "feat(account): 휴대전화 인증을 MO 방식으로 교체

발급과 확인 두 엔드포인트로 바꾼다. 서버가 코드를 보내는 대신 사용자가
대표번호로 보내고, 사용자가 확인 버튼을 누를 때 서버가 한 번 조회한다.

코드 원문을 저장한다. MO에서 코드는 화면에 표시되고 QR에 담기므로 비밀이
아니며, 조회 API의 text로 넘겨야 해서 해시로는 아무것도 할 수 없다. 같은
이유로 attempt_count와 5회 폐기를 삭제했다 — 제출 단계가 없어 추측할 대상이
존재하지 않는다.

세 목적이 한 테이블을 공유한다. user_id를 nullable로 내린 것은 가입과
비밀번호 찾기가 로그인 전 경로이기 때문이고, 그래서 속도 제한도 회원이
아니라 번호 기준이다.

PASSWORD_RESET 발급은 번호 선점을 보지 않는다. 여기서 409를 내면 그 번호로
가입한 계정이 있는지가 드러난다.

확인 상한 10회는 무료 플랜 월 10,000 호출을 지키기 위한 것이다. 인증
한 건이 QR 1회 + 확인 몇 회로 끝나 월 3,000건 이상을 처리한다."
```

---

## Task 3: 가입에 인증된 번호를 요구한다

**Files:**
- Modify: `backend/src/main/java/com/getit/account/dto/SignupRequest.java`
- Modify: `backend/src/main/java/com/getit/account/AuthService.java`
- Modify: `backend/src/main/java/com/getit/account/AuthController.java`
- Test: `backend/src/test/java/com/getit/account/AuthApiTest.java`

**Interfaces:**
- Consumes: `PhoneVerification.isVerified()`, `getVerifiedAt()`, `getPurpose()`, `getPhoneNumber()`, `consume(Instant)`; `PhoneVerificationRepository.findById(Long)`; `PhoneErrors.notVerified()`, `verificationNotFound()`, `codeDiscarded()`, `codeExpired()`, `phoneNumberTaken()`; `UserRepository.existsByPhoneNumberAndPhoneVerifiedAtIsNotNull(String)`; `User.verifyPhone(String, Instant)`
- Produces: `SignupRequest(String email, String password, String nickname, Long phoneVerificationId)`; `AuthService.TICKET_TTL = Duration.ofMinutes(10)`

- [ ] **Step 1: 실패하는 테스트를 `AuthApiTest`에 더한다**

기존 `signup(...)` 헬퍼를 인증 건을 만들어 끼우도록 고치고, 아래 테스트를 추가한다. 헬퍼는 이 파일 안에서만 쓰이므로 별도 픽스처 클래스를 만들지 않는다(가입을 쓰는 테스트 파일은 이 하나뿐이다).

```java
    /** 가입에 쓸 인증 건을 만들고 소유 확인까지 마친 뒤 그 id를 돌려준다. */
    private long verifiedSignupTicket(String phone) throws Exception {
        String body = mockMvc.perform(post("/api/phone-verifications")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"phoneNumber":"%s","purpose":"SIGNUP"}""".formatted(phone)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long id = ((Number) JsonPath.read(body, "$.id")).longValue();
        stub().deliver(phone, JsonPath.read(body, "$.code"));
        mockMvc.perform(post("/api/phone-verifications/" + id + "/check"))
                .andExpect(status().isOk());
        return id;
    }

    @Test
    @DisplayName("인증 건이 없으면 가입은 422다")
    void signupRequiresVerification() throws Exception {
        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"a@b.com","password":"password1","nickname":"닉"}"""))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    @DisplayName("소유 확인 전 인증 건으로는 가입할 수 없다")
    void signupRejectsUnverifiedTicket() throws Exception {
        String body = mockMvc.perform(post("/api/phone-verifications")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"phoneNumber":"01012345678","purpose":"SIGNUP"}"""))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long id = ((Number) JsonPath.read(body, "$.id")).longValue();

        mockMvc.perform(signup(EMAIL, PASSWORD, NICKNAME, id))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PHONE_NOT_VERIFIED"));
    }

    @Test
    @DisplayName("가입하면 인증된 번호가 회원에 기록된다")
    void signupRecordsVerifiedPhone() throws Exception {
        long ticket = verifiedSignupTicket("01012345678");

        mockMvc.perform(signup(EMAIL, PASSWORD, NICKNAME, ticket))
                .andExpect(status().isCreated());

        User user = userRepository.findByEmail(EMAIL).orElseThrow();
        assertThat(user.getPhoneNumber()).isEqualTo("01012345678");
        assertThat(user.getPhoneVerifiedAt()).isNotNull();
    }

    @Test
    @DisplayName("같은 인증 건으로 두 번 가입할 수 없다")
    void ticketIsSingleUse() throws Exception {
        long ticket = verifiedSignupTicket("01012345678");
        mockMvc.perform(signup(EMAIL, PASSWORD, NICKNAME, ticket))
                .andExpect(status().isCreated());

        mockMvc.perform(signup("other" + DOMAIN, PASSWORD, "다른닉네임", ticket))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PHONE_CODE_DISCARDED"));
    }

    @Test
    @DisplayName("PASSWORD_RESET 인증 건으로는 가입할 수 없다")
    void rejectsWrongPurpose() throws Exception {
        String body = mockMvc.perform(post("/api/phone-verifications")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"phoneNumber":"01012345678","purpose":"PASSWORD_RESET"}"""))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long id = ((Number) JsonPath.read(body, "$.id")).longValue();
        stub().deliver("01012345678", JsonPath.read(body, "$.code"));
        mockMvc.perform(post("/api/phone-verifications/" + id + "/check"))
                .andExpect(status().isOk());

        mockMvc.perform(signup(EMAIL, PASSWORD, NICKNAME, id))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PHONE_VERIFICATION_NOT_FOUND"));
    }
```

기존 `signup` 헬퍼의 시그니처를 바꾼다:

```java
    private static MockHttpServletRequestBuilder signup(
            String email, String password, String nickname, long phoneVerificationId) {
        return post("/api/auth/signup")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"email":"%s","password":"%s","nickname":"%s","phoneVerificationId":%d}"""
                        .formatted(email, password, nickname, phoneVerificationId));
    }
```

이 파일의 기존 호출부(`signup(EMAIL, PASSWORD, NICKNAME)` 등 7곳)는 전부 `verifiedSignupTicket(...)`으로 티켓을 먼저 만들어 넘기도록 고친다. 번호는 테스트마다 달라야 하므로 `01012345678`, `01012345679`처럼 마지막 자리를 바꿔 쓴다 — 같은 번호를 두 계정이 인증할 수 없다(`ACC-PHONE-003`). `PhoneVerificationApiTest`와 같은 `StubConfig`·`stub()` 조합을 이 파일에도 넣는다 — 기존 `@Import(TestcontainersConfiguration.class)`를 `@Import({TestcontainersConfiguration.class, AuthApiTest.StubConfig.class})`로 바꾸고, `JsonPath`는 이 파일이 이미 임포트하고 있다.

- [ ] **Step 2: 실패를 확인한다**

Run: `cd backend && ./gradlew test --tests 'com.getit.account.AuthApiTest'`
Expected: 컴파일 실패 — `SignupRequest`에 `phoneVerificationId`가 없다.

- [ ] **Step 3: `SignupRequest`를 고친다**

```java
public record SignupRequest(
        @NotBlank @Email @Size(max = 120) String email,
        @NotBlank @Size(min = 8, max = 72) String password,
        @NotBlank @Size(min = 1, max = 30) String nickname,
        @NotNull Long phoneVerificationId) {
}
```

클래스 주석에 한 문단을 더한다:

```
 * <p>{@code phoneVerificationId}는 소유 확인을 마친 {@code SIGNUP} 목적의 인증 건이어야 한다
 * ({@code ACC-AUTH-001}). 가입을 가볍게 유지한다는 원래 취지를 뒤집은 것인데, 비밀번호를
 * 되찾는 유일한 수단이 인증된 번호이기 때문이다 — 번호 없는 계정은 잠기면 열 방법이 없다.
```

- [ ] **Step 4: `AuthService.signUp`을 고친다**

`AuthService`에 저장소 둘을 주입한다(`PhoneVerificationRepository`). 생성자 인자와 필드를 함께 추가한다. 그리고 `signUp`을 아래로 바꾼다:

```java
    /** 인증 티켓의 수명. 소유 확인 뒤 이 시간 안에 가입을 끝내야 한다. */
    static final Duration TICKET_TTL = Duration.ofMinutes(10);

    @Transactional
    public MyProfileResponse signUp(SignupRequest request) {
        Instant now = Kst.now();
        PhoneVerification ticket = requireVerifiedSignupTicket(request.phoneVerificationId(), now);

        if (userRepository.existsByEmail(request.email())) {
            throw AuthErrors.emailDuplicate();
        }
        if (userRepository.existsByNickname(request.nickname())) {
            throw AuthErrors.nicknameDuplicate();
        }
        if (userRepository.existsByPhoneNumberAndPhoneVerifiedAtIsNotNull(ticket.getPhoneNumber())) {
            throw PhoneErrors.phoneNumberTaken();
        }

        User user = User.signUp(
                request.email(), passwordEncoder.encode(request.password()), request.nickname());
        user.verifyPhone(ticket.getPhoneNumber(), now);
        try {
            // 위 검사들과 INSERT 사이에 다른 요청이 같은 값을 넣을 수 있다. 유니크 제약이
            // 최종 판정자이므로 위반을 409로 되돌린다 — 500으로 나가면 계약이 아니다.
            userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            throw isNicknameConflict(e)
                    ? AuthErrors.nicknameDuplicate()
                    : AuthErrors.emailDuplicate();
        }
        ticket.consume(now);
        return MyProfileResponse.ofNewUser(user);
    }

    /**
     * 가입에 쓸 수 있는 인증 건인가.
     *
     * <p>목적이 다른 건은 <b>404</b>다. 403이 아닌 것은 소유자 개념이 없기 때문이고, 409가
     * 아닌 것은 가입 화면에서 도달할 수 없는 id이기 때문이다 — 그 회원에게 그런 티켓은 없다.
     */
    private PhoneVerification requireVerifiedSignupTicket(Long verificationId, Instant now) {
        PhoneVerification ticket = verificationRepository.findById(verificationId)
                .orElseThrow(PhoneErrors::verificationNotFound);
        if (ticket.getPurpose() != VerificationPurpose.SIGNUP) {
            throw PhoneErrors.verificationNotFound();
        }
        if (ticket.isConsumed()) {
            throw PhoneErrors.codeDiscarded();
        }
        if (!ticket.isVerified()) {
            throw PhoneErrors.notVerified();
        }
        if (!ticket.getVerifiedAt().plus(TICKET_TTL).isAfter(now)) {
            throw PhoneErrors.codeExpired();
        }
        return ticket;
    }
```

- [ ] **Step 5: `AuthController`의 가입 설명을 고친다**

```java
    @Operation(summary = "회원가입",
            description = "이메일·비밀번호·닉네임과 소유 확인을 마친 휴대전화 인증 건으로 회원 1건을 만듭니다. 액세스 토큰은 로그인에서 발급합니다.")
```

클래스 주석의 "비밀번호 재설정·이메일 인증·소셜 로그인·세션 목록 조회는 없다"는 이 태스크에서 건드리지 않는다 — S15P21B105-119가 그중 하나를 빼면서 함께 고친다.

- [ ] **Step 6: 통과를 확인한다**

Run: `cd backend && ./gradlew test --tests 'com.getit.account.AuthApiTest'`
Expected: PASS

- [ ] **Step 7: 커밋한다**

```bash
git add backend/src/main/java/com/getit/account/ backend/src/test/java/com/getit/account/AuthApiTest.java
git commit -m "feat(account): 회원가입에 인증된 휴대전화번호를 요구한다

가입을 가볍게 유지한다는 원래 취지를 뒤집었다. 비밀번호를 되찾는 유일한
수단이 인증된 번호라서, 번호 없는 계정은 잠기면 열 방법이 없기 때문이다.

소유 확인을 마친 SIGNUP 목적의 인증 건만 통과하며, 확인 후 10분 안에
가입을 끝내야 한다. 가입에 성공하면 그 건을 소진해 같은 티켓으로 두 번
가입할 수 없다.

목적이 다른 건은 404다. 소유자 개념이 없어 403이 아니고, 가입 화면에서
도달할 수 없는 id라 409도 아니다."
```

---

## Task 4: Solapi를 알림 전용으로 물린다

**Files:**
- Modify: `backend/src/main/java/com/getit/account/SmsSenderFallbackConfig.java`
- Modify: `backend/src/main/resources/application.yml`
- Modify: `backend/.env.example`
- Modify: `backend/.env` (로컬 파일. `GETIT_SMS_LOG_CODE` 줄을 지운다)
- Test: `backend/src/test/java/com/getit/account/SolapiSmsSenderContextTest.java`

**Interfaces:**
- Consumes: 없음
- Produces: 없음 (제거만 한다)

- [ ] **Step 1: 남은 인증 의존이 없는지 확인한다**

Run: `cd backend && grep -rn 'SmsSender\|log-code\|logCode\|GETIT_SMS_LOG_CODE' src/ ../backend/.env.example`
Expected: `notify/SmsChannel.java`, `SmsSender.java`, `Solapi*`, `SmsSenderFallbackConfig.java`만 남아 있어야 한다. `PhoneVerificationService`가 목록에 있으면 Task 2가 덜 끝난 것이다.

- [ ] **Step 2: `SmsSenderFallbackConfig`에서 코드 로깅 분기를 걷어낸다**

`getit.sms.log-code`를 읽어 인증코드를 로그로 찍던 분기를 지운다. 대체 발송기는 남기고, 로그는 "발송을 버렸다" 한 줄로 통일한다:

```java
        return (phoneNumber, text) -> {
            String masked = phoneNumber.substring(Math.max(0, phoneNumber.length() - 4));
            log.warn("SmsSender가 없어 발송을 버린다. to=****{}, {}자", masked, text.length());
        };
```

`@ConditionalOnMissingBean(SmsSender.class)`와 `@Configuration`은 그대로 둔다 — 알림 채널이 이 빈을 계속 쓴다.

- [ ] **Step 3: 설정에서 `log-code`를 지운다**

`backend/src/main/resources/application.yml`의 `getit.sms.log-code` 세 줄(주석 포함)을 지운다. `sms:` 블록이 비면 블록 자체를 지우고, 그 위의 솔라피 설명 주석에서 인증코드 언급을 알림 발송 언급으로 고친다:

```yaml
  # 솔라피 SMS(getit.sms.solapi.*)는 여기에 기본값을 두지 않는다. 빈 문자열이라도 값이
  # 있으면 @ConditionalOnProperty가 "설정됨"으로 보고 발송기를 만들려다 기동이 깨진다.
  # 환경 변수 GETIT_SMS_SOLAPI_API_KEY·GETIT_SMS_SOLAPI_API_SECRET·GETIT_SMS_SOLAPI_SENDER를
  # 주입하면 스프링이 그대로 바인딩하고, 없으면 로깅 대체 발송기가 남는다(SolapiEnvVarNameTest가
  # 고정한다). 필요한 변수 목록의 정본은 backend/.env.example이다.
  #
  # 솔라피는 이제 알림 발송에만 쓴다. 휴대전화 인증은 getit.octomo.*로 옮겼다.
  # 계약은 docs/integrations/solapi-sms-contract.md다.
```

`backend/.env.example`에서 `GETIT_SMS_LOG_CODE` 항목(주석 포함)을 지우고, 솔라피 설명을 "알림 발송용"으로 고친다. `backend/.env`에서도 그 줄을 지운다.

- [ ] **Step 4: `SolapiSmsSenderContextTest`를 확인한다**

Run: `cd backend && ./gradlew test --tests 'com.getit.account.Solapi*'`
Expected: PASS. 실패하면 그 테스트가 `log-code`나 인증 경로를 참조하고 있는 것이므로 알림 경로 기준으로 고친다.

- [ ] **Step 5: 전체 테스트를 돌린다**

Run: `cd backend && ./gradlew test`
Expected: 전부 PASS

- [ ] **Step 6: 커밋한다**

```bash
git add backend/src/main/java/com/getit/account/SmsSenderFallbackConfig.java \
        backend/src/main/resources/application.yml backend/.env.example \
        backend/src/test/java/com/getit/account/
git commit -m "refactor(account): 솔라피를 알림 발송 전용으로 물린다

휴대전화 인증이 OCTOMO로 옮겨가면서 SmsSender를 쓰는 곳이 notify/SmsChannel
하나만 남았다. 대체 발송기는 그대로 둔다 — 알림은 못 보내도 웹 알림함이
원본을 갖고 있어 조용히 물러나는 것이 옳은 동작이다.

GETIT_SMS_LOG_CODE를 삭제했다. MO에서는 코드가 응답 본문으로 내려오므로
로그에서 찾을 이유가 없다."
```

---

## Task 5: 문서 개정

코드보다 이쪽이 크다. 규범 원본을 뒤집는 일이기 때문이다.

**Files:**
- Create: `docs/integrations/octomo-contract.md`
- Modify: `docs/requirements/account-requirements.md`
- Modify: `docs/erd/getit-erd.md`
- Modify: `docs/api/account-api.md`
- Modify: `docs/sequences/` (휴대전화 인증 시퀀스)
- Modify: `docs/integrations/solapi-sms-contract.md`
- Modify: `backend/CLAUDE.md`

**Interfaces:**
- Consumes: Task 1–4가 확정한 실제 동작
- Produces: 없음

- [ ] **Step 1: 제공자 계약 문서를 쓴다**

`docs/integrations/octomo-contract.md`를 만든다. 설계 문서 §2와 §7을 옮기되, 헤더 표(대상·근거·실물 검증일)는 `docs/integrations/web-push-contract.md`의 형식을 그대로 따른다. 반드시 담을 것: 두 엔드포인트의 URL·헤더·본문·응답, **성공이 201이라는 사실**, 오류 코드 표와 우리 응답으로의 매핑, 대표번호 공유와 접두사 규칙, 호출 예산과 그것이 폴링을 금지하는 이유, 무료 플랜의 앱 1개 제약.

- [ ] **Step 2: 요구사항을 고친다**

`docs/requirements/account-requirements.md`에서:

| 대상 | 변경 |
|---|---|
| `ACC-AUTH-001` (매니페스트 43행·본문 87행) | "유일한 이메일, 비밀번호, 유일한 닉네임"에 "소유 확인을 마친 휴대전화번호"를 더한다 |
| `ACC-PHONE-001` | "서버가 코드를 발송하고 회원이 제출"을 "회원이 지정 번호로 코드를 발신하고 서버가 조회해 확인"으로 바꾼다 |
| `ACC-PHONE-002` | 6자리 유지, 만료 3분 → 5분. **"복호화 가능한 형태로 저장하지 않는다"와 "5회 실패 후 폐기"를 삭제하고**, 설계 §3의 근거(코드가 비밀이 아니며 증명 대상이 발신 사실이라는 것)를 적는다 |
| `ACC-PHONE-005` (신설) | 인증 목적 세 가지와 목적별 소진 규칙 |
| §9 인수조건 | `AC-ACC-AUTH-001`, `AC-ACC-PHONE-001`, `AC-ACC-PHONE-002`를 고치고 `AC-ACC-PHONE-005`를 추가한다 |
| §10 | 가정 A1에 `ACC-PHONE-002` 완화의 근거를 추가한다. **A1의 "비밀번호를 되찾을 수 없다"는 이 태스크에서 건드리지 않는다** — S15P21B105-119의 몫이다 |

§1.1의 "비밀번호 재설정 흐름"도 이 태스크에서 건드리지 않는다.

- [ ] **Step 3: ERD를 고친다**

`docs/erd/getit-erd.md` §3.20 `phone_verification` 컬럼표를 V22 이후의 실제 스키마로 바꾼다. `code_hash`·`attempt_count` 행을 지우고 `purpose`·`code`·`verified_at`·`check_count` 행을 넣으며, `user_id`의 NULL 여부와 새 인덱스 `ix_phone_verification_phone`을 반영한다. 표 아래 설명에서 "코드 원문은 저장하지 않는다"를 지우고 이유를 뒤집어 적는다.

§3.2의 고정값 목록에 `phone_verification.purpose`의 세 값을 추가한다.

- [ ] **Step 4: API 명세를 고친다**

`docs/api/account-api.md` §3을 두 엔드포인트로 전면 개정한다. `POST /api/phone-verifications`(발급)와 `POST /api/phone-verifications/{phoneVerificationId}/check`(확인)이며, 기존 `/verify` 절을 지운다. 각 절에 요청·응답 예시, 검증 표, 상태 선행조건, 부수 효과, 오류 표를 기존 형식대로 담는다.

§2 signup에 `phoneVerificationId` 필드와 그 선행조건, 새 오류(`PHONE_NOT_VERIFIED`·`PHONE_CODE_DISCARDED`·`PHONE_CODE_EXPIRED`·`PHONE_VERIFICATION_NOT_FOUND`·`PHONE_NUMBER_TAKEN`)를 추가한다.

문서 머리의 엔드포인트 개수를 실제 수로 맞춘다.

- [ ] **Step 5: 시퀀스와 솔라피 계약을 고친다**

`docs/sequences/`에서 휴대전화 인증 시퀀스를 찾아(`grep -rln 'phone-verification\|휴대전화 인증' docs/sequences/`) MO 흐름으로 바꾼다. 트랜잭션 경계가 달라진 것이 핵심이다 — 커밋 후 외부 발송이 사라지고, 대신 확인 요청 트랜잭션 안에서 제공자를 조회한다.

`docs/integrations/solapi-sms-contract.md`에서 인증코드 발송 용도를 지우고 알림 발송 전용임을 적는다.

- [ ] **Step 6: `backend/CLAUDE.md`를 갱신한다**

테스트 기준선 개수를 실제 값으로 고치고(`./gradlew test`의 마지막 요약), 인증 제공자가 OCTOMO라는 사실과 키가 없으면 인증 경로가 503이라는 것을 적는다.

- [ ] **Step 7: 문서 검증을 돌린다**

```bash
cd /home/ssafy/workspace/getit
for f in docs/requirements/*.md; do
  awk -F'|' -v F="$f" '
    $2 ~ /^ [A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ | $/,"",id); m[id]++ }
    $2 ~ /^ AC-[A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ AC-| $/,"",id); a[id]++ }
    END { d=0; for(i in m) if(!(i in a)) d++; for(i in a) if(!(i in m)) d++;
          printf "%-50s %d/%d mismatch=%d\n", F, length(m), length(a), d }' "$f"
done
grep -hoE '^### (GET|POST|PATCH|PUT|DELETE) /api/[^ ]*' docs/api/*.md | sort | uniq -d
grep -rnE 'TB[D]|TO[D]O|미정|추후 결정' docs/
```

Expected: 모든 파일 `mismatch=0`, 중복 경로 없음, 금지어 없음.

- [ ] **Step 8: 낡은 인용을 쓸어낸다**

```bash
cd /home/ssafy/workspace/getit
grep -rn 'code_hash\|attempt_count\|5회 실패\|인증코드를 SMS\|SMS로 보냅니다' docs/ backend/src/
```

남은 곳을 전부 고친다. 코드 주석도 포함이다.

- [ ] **Step 9: 커밋한다**

```bash
git add docs/ backend/CLAUDE.md
git commit -m "docs(account): 휴대전화 인증 MO 전환을 규범 문서에 반영

ACC-PHONE-002에서 원문 미저장과 5회 실패 폐기를 뺐다. MO에서 코드는
화면에 표시되는 값이라 비밀이 아니고, 증명 대상이 발신 사실이라 추측할
대상 자체가 없다. 완화가 아니라 위협 모델이 바뀐 결과다.

ACC-AUTH-001에 인증된 번호를 더하고 ACC-PHONE-005로 목적 세 가지를
규정했다. 비밀번호 재설정 관련 조항(§1.1, §10 A1)은 건드리지 않았다 —
후속 작업의 몫이다.

octomo-contract.md를 만들고 solapi-sms-contract.md에서 인증 용도를 뺐다."
```

---

## Task 6: 프론트엔드를 새 계약에 맞춘다

같은 리포 안에 소비자가 있는 계약을 바꿨으므로 같은 MR에서 맞춘다. 안 고치면 병합 직후 **아무도 가입할 수 없고** 휴대전화 인증 화면이 404를 부른다.

지금 화면은 MT 모양이다 — 코드 입력창, 남은 시도 횟수, "3분 유효", "5회 틀리면", `PHONE_CODE_MISMATCH`. MO에는 그 개념들이 **존재하지 않는다.** 사용자는 코드를 입력하지 않고 문자로 보내며, 틀릴 기회라는 것이 없다.

**Files:**
- Modify: `frontend/src/api/account.ts`
- Modify: `frontend/src/features/account/PhoneVerificationPanel.tsx`
- Modify: `frontend/src/features/account/PhoneVerificationPanel.test.tsx`
- Modify: `frontend/src/pages/AuthPage.tsx`
- Modify: `frontend/src/pages/AuthPage.test.tsx`
- Modify: `frontend/src/auth/AuthProvider.tsx`
- Modify: `frontend/CLAUDE.md` (테스트 파일 개수·라우트 수가 바뀌면 함께)

**Interfaces:**
- Consumes: Task 2·3이 확정한 서버 계약 — `POST /api/phone-verifications` `{phoneNumber, purpose, channel?}` → `201 {id, code, sendTo, smsUri, qrCode, expiresAt}`, `POST /api/phone-verifications/{id}/check` → `200 {verified, expiresAt}`, `POST /api/auth/signup` `{email, password, nickname, phoneVerificationId}`
- Produces: 없음 (프론트엔드가 종점이다)

- [ ] **Step 1: API 계층을 교체한다**

`frontend/src/api/account.ts`의 타입 둘과 메서드 둘을 아래로 바꾼다.

```ts
export type VerificationPurpose = 'SIGNUP' | 'CHANGE' | 'PASSWORD_RESET'

export type PhoneVerificationIssued = {
  id: number
  /** 사용자가 문자로 보낼 본문 전체. 예: "GETIT 482913" */
  code: string
  /** 문자를 보낼 번호. "1666-3538" */
  sendTo: string
  /** 모바일에서 누르면 본문이 채워진 문자 앱이 열린다 */
  smsUri: string
  /** PC 요청에만 채워진다. data:image/png;base64,... */
  qrCode: string | null
  expiresAt: string
}

export type PhoneCheckResult = {
  verified: boolean
  expiresAt: string
}
```

`PhoneVerificationRequest`와 `PhoneVerificationResult`는 지운다. 메서드는 이렇게 된다.

```ts
  signup: (body: {
    email: string; password: string; nickname: string; phoneVerificationId: number
  }) => apiRequest<UserProfile>('/api/auth/signup', { method: 'POST', body }),

  /**
   * 인증 발급. purpose가 CHANGE일 때만 토큰이 필요하다 — 가입과 비밀번호 찾기는 로그인 전 경로다.
   * channel은 QR이 필요할 때만 'PC'로 보낸다. QR 발급도 제공자 호출 예산을 쓴다.
   */
  requestPhoneVerification: (
    phoneNumber: string,
    purpose: VerificationPurpose,
    options: { token?: string; channel?: 'MOBILE' | 'PC' } = {},
  ) => apiRequest<PhoneVerificationIssued>('/api/phone-verifications', {
    method: 'POST',
    token: options.token,
    body: { phoneNumber, purpose, ...(options.channel ? { channel: options.channel } : {}) },
  }),

  /** 소유 확인. 사용자가 문자를 보낸 뒤 버튼을 누를 때만 호출한다 — 폴링하지 않는다. */
  checkPhoneVerification: (id: number, options: { token?: string } = {}) =>
    apiRequest<PhoneCheckResult>(`/api/phone-verifications/${id}/check`, {
      method: 'POST', token: options.token,
    }),
```

`apiRequest`가 `token`을 optional로 받는지 먼저 확인하고, 아니면 그렇게 만든다.

- [ ] **Step 2: 패널을 MO 흐름으로 다시 쓴다**

`PhoneVerificationPanel.tsx`는 화면 상태가 둘뿐이다.

**상태 A — 번호 입력.** 지금과 같되 정규식이 `/^010\d{8}$/`로 좁아진다. 오류 문구는 `'휴대전화번호는 010으로 시작하는 숫자 11자리입니다.'`. 버튼은 `'인증 코드 받기'`.

**상태 B — 문자 보내고 확인.** 발급 응답을 받은 뒤. 담을 것:

- 코드를 크게 표시한다. `issued.code` 그대로(접두사 포함).
- 안내문: `` `${issued.sendTo}로 아래 내용을 그대로 보내주세요.` ``
- 모바일: `issued.smsUri`를 `href`로 하는 `<a>`. 문구 `'문자 앱으로 보내기'`.
- PC: `issued.qrCode`가 있으면 `<img src={issued.qrCode} alt="문자 보내기 QR 코드" />`와 문구 `'휴대폰으로 QR을 스캔하면 문자 앱이 열립니다.'`.
- 남은 시간 타이머. 기존 `secondsUntil`·`formatTimer`를 그대로 쓴다.
- 버튼 `'인증 확인'`. 누르면 `checkPhoneVerification`.
- 안내문: `'문자를 보낸 뒤 인증 확인을 눌러주세요.'`
- **문자 요금 안내**: `'문자 요금은 발신자 부담입니다.'` (설계 §12)

지우는 것: 코드 입력 `TextField`, `codePattern`, `remainingAttempts` 상태와 그 표시, `'남은 시도'` 문구, `PHONE_CODE_MISMATCH` 항목, "3분"과 "5회" 문구.

바뀌는 안내문:

```
코드는 발급 후 5분 동안 유효합니다. 문자를 보낸 뒤 인증 확인을 눌러주세요.
```

`errorMessages`는 이렇게 된다.

```ts
const errorMessages: Record<string, string> = {
  PHONE_NUMBER_TAKEN: '다른 계정에서 이미 인증한 번호입니다.',
  PHONE_CODE_EXPIRED: '인증 시간이 만료되었습니다. 새 코드를 요청해주세요.',
  PHONE_CODE_DISCARDED: '이 인증 요청은 더 이상 사용할 수 없습니다. 새 코드를 요청해주세요.',
  PHONE_VERIFICATION_NOT_FOUND: '인증 요청을 찾을 수 없습니다. 새 코드를 요청해주세요.',
  FORBIDDEN: '이 인증 요청을 확인할 권한이 없습니다.',
  RATE_LIMITED: '요청이 너무 잦습니다. 잠시 후 다시 시도해주세요.',
  VALIDATION_FAILED: '입력 형식을 다시 확인해주세요.',
  PROVIDER_UNAVAILABLE: '인증 서비스와 연결하지 못했습니다. 잠시 후 다시 시도해주세요.',
}
```

**`verified: false`는 오류가 아니다.** 200으로 오며, 화면은 `'아직 문자가 도착하지 않았습니다. 문자를 보낸 뒤 다시 눌러주세요.'`를 `role="status"`로 띄우고 상태 B에 머문다. 이걸 오류로 그리면 정상 흐름에서 빨간 글씨가 뜬다.

**폴링을 넣지 않는다.** `setInterval`로 `check`를 부르는 코드를 쓰면 무료 호출 예산이 월 100건 남짓에 끝난다(설계 §2.3). 타이머는 남은 시간 표시에만 쓴다.

이 패널은 `purpose`를 prop으로 받는다 — MY 화면은 `'CHANGE'`(토큰 필요), 가입 화면은 `'SIGNUP'`(토큰 없음). 확인 성공 시 `onVerified(verificationId)`를 부르고, 가입 화면이 그 id를 들고 있는다.

`channel`은 화면 폭으로 정한다. `window.matchMedia('(pointer: coarse)').matches`면 `'MOBILE'`, 아니면 `'PC'`. 모바일에서 QR을 요청하지 않는 것이 호출 예산을 아끼는 유일한 수단이다.

- [ ] **Step 3: 가입 화면에 인증 단계를 넣는다**

`AuthPage.tsx`의 `mode === 'signup'`에 단계가 하나 생긴다. 지금은 이메일·비밀번호·닉네임을 받고 바로 `auth.signup`을 부른다. 이제 **인증을 마치기 전에는 가입 버튼이 동작하지 않는다.**

가장 작은 변경은 폼 안에 `PhoneVerificationPanel`을 `purpose="SIGNUP"`으로 끼우고, `onVerified`가 준 id를 `phoneVerificationId` 상태에 담는 것이다. 그 값이 `null`인 동안 제출 버튼은 `disabled`이며, 그 아래에 `'휴대전화 인증을 먼저 완료해주세요.'`를 둔다.

로그인 모드에서는 패널을 렌더링하지 않는다.

`AuthProvider.tsx`의 `signup(email, password, nickname)` 시그니처에 `phoneVerificationId: number`를 더하고 호출부를 맞춘다.

- [ ] **Step 4: 테스트를 다시 쓴다**

`PhoneVerificationPanel.test.tsx`가 덮을 것:

1. 번호 형식 위반(`0212345678`)이면 요청하지 않고 오류 문구를 띄운다.
2. 발급에 성공하면 코드·수신번호·`sms:` 링크가 화면에 있다.
3. PC 채널이면 QR `<img>`가 있고, 모바일이면 없다.
4. `verified: false` 응답은 오류가 아니라 `role="status"` 안내이며 상태 B에 머문다.
5. `verified: true`면 `onVerified`가 그 id로 불린다.
6. `PROVIDER_UNAVAILABLE`이면 해당 문구가 뜬다.
7. **폴링하지 않는다** — 발급 후 타이머를 진행시켜도 `checkPhoneVerification` 호출 수가 0이다. `vi.useFakeTimers()`로 30초를 흘리고 mock 호출 수를 단언한다. 이 테스트가 없으면 나중에 누가 "편의를 위해" 폴링을 넣어도 아무도 모른다.

`AuthPage.test.tsx`가 덮을 것:

8. 가입 모드에서 인증 전에는 제출 버튼이 `disabled`다.
9. 인증을 마치면 제출이 가능해지고, `signup` 호출 본문에 `phoneVerificationId`가 실린다.
10. 로그인 모드에는 인증 패널이 없다.

- [ ] **Step 5: 검사를 돌린다**

```bash
cd frontend && npm run lint && npm run test && npm run build
```

Expected: 전부 통과. `npm run build`가 `tsc -b`를 포함하므로 지운 타입을 아직 참조하는 곳이 있으면 여기서 잡힌다.

- [ ] **Step 6: 커밋한다**

```bash
git add frontend/
git commit -m "feat(frontend): 휴대전화 인증 화면을 MO 방식으로 교체

코드를 입력받던 화면을 코드를 보여주는 화면으로 바꾼다. 사용자가 문자를
보내고 확인 버튼을 누르면 서버가 한 번 조회한다. 남은 시도 횟수와 코드
입력창은 개념 자체가 사라져 지웠다.

폴링을 넣지 않는다. 무료 호출 예산이 월 10,000건이라 3초 간격 폴링은
인증 한 건이 100호출을 먹는다. 나중에 편의를 이유로 들어오지 못하도록
가짜 타이머로 호출 수가 0인 것을 테스트가 고정한다.

가입에 인증 단계를 넣었다. 서버가 phoneVerificationId를 필수로 요구하게
되어, 이 화면 없이는 아무도 가입할 수 없다."
```

---

## 실행 후 할 일 (계획 밖, 사람이 판단한다)

- **개발 서버 시드 계정 7개에 번호를 붙인다.** 실제 문자를 보낼 수 없으므로 DB에 직접 넣고, 그 사실을 시드 스크립트 주석에 남긴다. 번호는 실재하지 않는 대역을 쓰되 `010` + 8자리 형식은 지킨다(그 계정으로 실제 인증을 다시 하지는 못한다).
- **배포 환경에 `GETIT_OCTOMO_API_KEY`를 넣는다.** 넣기 전에는 가입과 인증이 503이다.
- **MR을 연다.** 백엔드와 프론트엔드가 한 MR이다 — 계약과 그 소비자를 갈라 놓으면 병합 사이에 develop이 깨진다.
- **원래 여기 있던 프론트엔드 항목은 Task 6으로 올라갔다.**
- (참고) 제목 `feat(account): OCTOMO MO 문자 인증 도입 [S15P21B105-118]`. 자동 CI가 없으므로 실행한 명령과 결과를 본문에 직접 적는다.
