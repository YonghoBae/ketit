# 비밀번호 찾기 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 휴대전화 번호의 소유를 증명하면 비밀번호를 재설정할 수 있게 하고, 회원가입과 재설정 화면에 비밀번호 확인 입력을 넣는다.

**Architecture:** 앞선 작업(S15P21B105-118)이 `purpose = PASSWORD_RESET`인 인증 건을 이미 발급·확인할 수 있게 만들어 뒀다. 남은 것은 그 인증 건을 소비하는 엔드포인트 하나와 화면 하나다. 새 테이블도 마이그레이션도 없다. 재설정에 성공하면 그 회원의 모든 세션을 폐기한다.

**Tech Stack:** Java 21 · Spring Boot 4.1.1 · Spring Data JPA · MySQL 8.4 · JUnit 5 · MockMvc · Testcontainers · React · vitest

**Spec:** `docs/superpowers/specs/2026-09-10-octomo-phone-auth-design.md` (§5.4와 §6.3이 이 작업의 근거다)

**Jira:** S15P21B105-119

**Branch:** `feature/S15P21B105-119-password-reset`, `develop`에서 딴다.

## Global Constraints

- **사용자는 휴대전화번호만 입력한다.** 이메일을 묻지 않는다. `ACC-PHONE-003`이 인증된 번호를 계정 하나에 묶으므로 번호만으로 계정이 유일하게 정해지고, 이메일까지 잊은 사람도 들어올 수 있다.
- **인증 발급은 계정 존재 여부를 흘리지 않는다.** 이미 구현돼 있다 — `PASSWORD_RESET` 목적에는 번호 선점 검사를 걸지 않는다. 이 작업에서 그 동작을 깨지 않는다.
- **인증 코드가 티켓의 소유 증표다.** 재설정 요청은 `phoneVerificationId`와 `code`를 함께 보낸다. 코드 불일치는 `check_count`를 태운 뒤 403이고, 상한 `MAX_CHECKS = 10`을 비교 **전에** 확인한다. 가입 경로(`AuthService.requireVerifiedSignupTicket`)가 같은 모양이며 그것을 따른다.
- **티켓은 1회용이고 소유 확인 후 10분간 유효하다**(`AuthService.TICKET_TTL`). 재설정에 성공하면 소진한다.
- **재설정은 토큰을 발급하지 않는다.** 200을 주고 클라이언트가 새 비밀번호로 로그인한다. 가입이 그러는 것과 같은 이유로 토큰 발급 경로를 하나로 유지한다.
- **비밀번호 확인 입력은 프론트엔드에서만 처리한다.** 서버로 두 번째 값을 보내지 않는다 — 오타 방지 UI 장치이지 보안 경계가 아니며, 서버로 보내면 검증 규칙이 두 곳에 생겨 갈라진다.
- 비밀번호 제약은 기존과 같다: 8–72자(`SignupRequest`의 `@Size(min = 8, max = 72)`).
- HTTP 오류 규약: 스키마에 없는 필드 400, 값 부적합 422, 타인 리소스 403, 없는 기능 404, 상태 충돌 409.
- 커밋은 Conventional Commits, 한국어 본문, 제목 끝에 마침표 없음, Jira 키 없음.
- 백엔드 테스트는 배포 서버에서 돈다(`backend/CLAUDE.md` 명령어 절). 기준선은 실행해서 재고 그 값을 쓴다 — 넘겨받은 숫자를 믿지 않는다(632·623·629 세 갈래였다).

---

## 파일 구조

### 새로 만드는 파일

| 경로 | 책임 |
|---|---|
| `backend/src/main/java/com/getit/account/dto/PasswordResetRequest.java` | 재설정 요청 본문 |
| `frontend/src/pages/PasswordResetPage.tsx` | 번호 인증 → 새 비밀번호 설정 화면 |
| `frontend/src/pages/PasswordResetPage.test.tsx` | 그 화면의 테스트 |

### 고치는 파일

| 경로 | 무엇을 |
|---|---|
| `backend/src/main/java/com/getit/account/AuthService.java` | `resetPassword` 추가 |
| `backend/src/main/java/com/getit/account/AuthController.java` | 엔드포인트 추가, 클래스 주석에서 "비밀번호 재설정은 없다" 제거 |
| `backend/src/main/java/com/getit/account/AuthErrors.java` | `accountNotFound()` 추가 |
| `backend/src/main/java/com/getit/account/User.java` | `changePassword` 추가 |
| `backend/src/main/java/com/getit/account/UserRepository.java` | 번호로 회원 조회 추가 |
| `backend/src/main/java/com/getit/account/UserSessionRepository.java` | 회원의 살아 있는 세션 일괄 폐기 추가 |
| `backend/src/main/java/com/getit/common/security/SecurityConfig.java` | 공개 POST 목록에 경로 추가 |
| `backend/src/test/java/com/getit/account/AuthApiTest.java` | 재설정 테스트 |
| `docs/requirements/account-requirements.md` | §1.1·§10 A1 뒤집기, `ACC-AUTH-008`과 `AC-` 행 신설 |
| `docs/api/account-api.md` | §2에 재설정 절 신설, 엔드포인트 개수 갱신 |
| `docs/README.md` | 요구사항·엔드포인트 총계 갱신 |
| `backend/CLAUDE.md` | 테스트 기준선 갱신 |
| `frontend/src/api/account.ts` | `resetPassword` 추가 |
| `frontend/src/pages/AuthPage.tsx` | 비밀번호 확인 입력, 로그인 화면에 재설정 링크 |
| `frontend/src/pages/AuthPage.test.tsx` | 확인 입력 테스트 |
| `frontend/src/App.tsx` | `/password-reset` 라우트 |
| `frontend/src/AppShell/AppShell.tsx` | 새 라우트의 크롬 한 줄 |

---

## Task 1: 재설정 엔드포인트

**Files:**
- Create: `backend/src/main/java/com/getit/account/dto/PasswordResetRequest.java`
- Modify: `backend/src/main/java/com/getit/account/AuthService.java`, `AuthController.java`, `AuthErrors.java`, `User.java`, `UserRepository.java`, `UserSessionRepository.java`, `backend/src/main/java/com/getit/common/security/SecurityConfig.java`
- Test: `backend/src/test/java/com/getit/account/AuthApiTest.java`

**Interfaces:**
- Consumes: `PhoneVerification`(`getPurpose`·`getCode`·`isVerified`·`getVerifiedAt`·`isConsumed`·`consume`·`recordCheck`·`getCheckCount`), `VerificationPurpose.PASSWORD_RESET`, `PhoneVerificationRepository.findByIdForUpdate`, `PhoneErrors.verificationNotFound/codeDiscarded/notVerified/codeExpired/tooManyChecks`, `PhoneVerificationService.MAX_CHECKS`, `AuthService.TICKET_TTL`
- Produces: `POST /api/auth/password-reset`; `AuthErrors.accountNotFound()`; `User.changePassword(String)`; `UserRepository.findByPhoneNumberAndPhoneVerifiedAtIsNotNull(String)`; `UserSessionRepository.revokeAllLive(Long, Instant)`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`AuthApiTest`에 아래를 더한다. 이 클래스는 이미 `0102000xxxx` 번호 대역과 `@auth.test` 이메일 도메인을 소유하고 자기 행만 지운다 — 그 규율을 그대로 따른다. 인증 티켓을 만드는 헬퍼(`issueSignupTicket`/`verifiedSignupTicket`)가 이미 있으니, 목적만 바꾼 형태를 하나 더 만든다.

```java
    /** PASSWORD_RESET 목적의 인증 건을 만들고 소유 확인까지 마친다. */
    private record Ticket(long id, String code) { }

    private Ticket verifiedResetTicket(String phone) throws Exception {
        String body = mockMvc.perform(post("/api/phone-verifications")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"phoneNumber":"%s","purpose":"PASSWORD_RESET"}""".formatted(phone)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long id = ((Number) JsonPath.read(body, "$.id")).longValue();
        String code = JsonPath.read(body, "$.code");
        stub().deliver(phone, code);
        mockMvc.perform(post("/api/phone-verifications/" + id + "/check")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\\"code\\":\\"%s\\"}".formatted(code)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true));
        return new Ticket(id, code);
    }

    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder resetRequest(
            Ticket ticket, String newPassword) {
        return post("/api/auth/password-reset")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"phoneVerificationId":%d,"code":"%s","newPassword":"%s"}"""
                        .formatted(ticket.id(), ticket.code(), newPassword));
    }

    @Test
    @DisplayName("번호 소유를 증명하면 비밀번호를 바꾸고 새 비밀번호로 로그인된다")
    void resetsPasswordAndLetsUserLogIn() throws Exception {
        String phone = "01020000010";
        signUpWith(EMAIL, PASSWORD, NICKNAME, phone);
        Ticket ticket = verifiedResetTicket(phone);

        mockMvc.perform(resetRequest(ticket, "newpassword1"))
                .andExpect(status().isOk());

        mockMvc.perform(login(EMAIL, PASSWORD)).andExpect(status().isUnauthorized());
        mockMvc.perform(login(EMAIL, "newpassword1")).andExpect(status().isOk());
    }

    @Test
    @DisplayName("재설정은 그 회원의 리프레시 토큰을 전부 죽인다")
    void resetRevokesEverySession() throws Exception {
        String phone = "01020000011";
        signUpWith(EMAIL, PASSWORD, NICKNAME, phone);
        String refreshToken = JsonPath.read(
                mockMvc.perform(login(EMAIL, PASSWORD)).andReturn().getResponse().getContentAsString(),
                "$.refreshToken");

        mockMvc.perform(resetRequest(verifiedResetTicket(phone), "newpassword1"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\\"refreshToken\\":\\"%s\\"}".formatted(refreshToken)))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("가입한 적 없는 번호는 404다 — 소유를 증명한 사람에게만 도달하므로 열거가 아니다")
    void unknownNumberIsNotFound() throws Exception {
        mockMvc.perform(resetRequest(verifiedResetTicket("01020000012"), "newpassword1"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ACCOUNT_NOT_FOUND"));
    }

    @Test
    @DisplayName("같은 티켓으로 두 번 재설정할 수 없다")
    void ticketIsSingleUse() throws Exception {
        String phone = "01020000013";
        signUpWith(EMAIL, PASSWORD, NICKNAME, phone);
        Ticket ticket = verifiedResetTicket(phone);
        mockMvc.perform(resetRequest(ticket, "newpassword1")).andExpect(status().isOk());

        mockMvc.perform(resetRequest(ticket, "anotherpass1"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PHONE_CODE_DISCARDED"));
    }

    @Test
    @DisplayName("SIGNUP 목적의 티켓으로는 재설정할 수 없고 없는 id와 구분되지 않는다")
    void rejectsWrongPurpose() throws Exception {
        String phone = "01020000014";
        signUpWith("other@auth.test", PASSWORD, "다른닉", phone);
        long id = verifiedSignupTicket("01020000015");

        mockMvc.perform(post("/api/auth/password-reset")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"phoneVerificationId":%d,"code":"GETIT 000000","newPassword":"newpassword1"}"""
                                .formatted(id)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PHONE_VERIFICATION_NOT_FOUND"));
    }

    @Test
    @DisplayName("코드가 틀리면 403이고 확인 상한을 1 태운다")
    void wrongCodeBurnsACheck() throws Exception {
        String phone = "01020000016";
        signUpWith(EMAIL, PASSWORD, NICKNAME, phone);
        Ticket ticket = verifiedResetTicket(phone);
        int before = checkCountOf(ticket.id());

        mockMvc.perform(post("/api/auth/password-reset")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"phoneVerificationId":%d,"code":"GETIT 000000","newPassword":"newpassword1"}"""
                                .formatted(ticket.id())))
                .andExpect(status().isForbidden());

        assertThat(checkCountOf(ticket.id())).isEqualTo(before + 1);
    }

    @Test
    @DisplayName("8자 미만 비밀번호는 422이고 아무것도 바꾸지 않는다")
    void rejectsShortPassword() throws Exception {
        String phone = "01020000017";
        signUpWith(EMAIL, PASSWORD, NICKNAME, phone);

        mockMvc.perform(resetRequest(verifiedResetTicket(phone), "short"))
                .andExpect(status().isUnprocessableEntity());

        mockMvc.perform(login(EMAIL, PASSWORD)).andExpect(status().isOk());
    }
```

`signUpWith(email, password, nickname, phone)`·`login(email, password)`·`checkCountOf(id)`·`verifiedSignupTicket(phone)`는 이미 이 클래스에 있거나 같은 모양의 헬퍼가 있다. **없는 것만 만들고, 있는 것은 재사용한다** — 먼저 파일을 읽어 확인한다.

- [ ] **Step 2: 실패를 확인한다**

Run: 배포 서버에서 `./gradlew test --tests 'com.getit.account.AuthApiTest'`
Expected: 컴파일 실패 — `/api/auth/password-reset`이 없다.

- [ ] **Step 3: 요청 DTO를 쓴다**

`backend/src/main/java/com/getit/account/dto/PasswordResetRequest.java`:

```java
package com.getit.account.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 비밀번호 재설정 요청. 검증 규칙의 정본은 docs/api/account-api.md §2다.
 *
 * <p><b>이메일을 받지 않는다.</b> 인증된 번호는 계정 하나에만 속하므로({@code ACC-PHONE-003})
 * 번호만으로 회원이 유일하게 정해지고, 이메일까지 잊은 회원도 들어올 수 있다.
 *
 * <p><b>비밀번호 확인 값을 받지 않는다.</b> 두 번 입력받는 것은 오타를 막는 화면의 장치이지
 * 서버가 판정할 계약이 아니다 — 서버로 보내면 같은 규칙이 두 곳에 생겨 갈라진다.
 *
 * @param code 발급 응답으로 받은 본문 전체(접두사 포함). 이 값이 티켓의 소유 증표다
 */
public record PasswordResetRequest(
        @NotNull Long phoneVerificationId,
        @NotBlank String code,
        @NotBlank @Size(min = 8, max = 72) String newPassword) {
}
```

- [ ] **Step 4: 도메인 조각들을 더한다**

`User.java`에 추가한다:

```java
    /**
     * 비밀번호 교체. 호출자가 이미 해시한 값을 받는다 — 인코더를 엔터티가 들지 않는다.
     *
     * <p>{@code ACC-AUTH-002}는 그대로다. 저장되는 것은 솔트를 포함한 단방향 해시뿐이고
     * 원문도 해시도 어떤 응답·로그에도 나가지 않는다.
     */
    public void changePassword(String newPasswordHash) {
        this.passwordHash = newPasswordHash;
    }
```

`UserRepository.java`에 추가한다:

```java
    /** 그 번호를 인증한 회원. 비밀번호 찾기가 번호만으로 계정을 특정한다({@code ACC-PHONE-003}). */
    Optional<User> findByPhoneNumberAndPhoneVerifiedAtIsNotNull(String phoneNumber);
```

`UserSessionRepository.java`에 추가한다:

```java
    /**
     * 그 회원의 살아 있는 세션을 전부 폐기한다.
     *
     * <p>비밀번호 재설정이 쓴다({@code ACC-AUTH-008}). 폐기하지 않으면 비밀번호를 바꾼
     * 의미가 없다 — 훔친 쪽이 이미 쥔 리프레시 토큰으로 계속 들어온다. 엔터티를 하나씩
     * 돌지 않고 한 문장으로 하는 것은 {@link #revokeIfLive}와 같은 이유다.
     *
     * @return 실제로 폐기된 세션 수
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update UserSession s
               set s.revokedAt = :now
             where s.userId = :userId
               and s.revokedAt is null
            """)
    int revokeAllLive(@Param("userId") Long userId, @Param("now") Instant now);
```

`AuthErrors.java`에 추가한다:

```java
    /**
     * 그 번호로 가입한 계정이 없다.
     *
     * <p><b>계정 열거가 아니다.</b> 이 응답은 그 번호의 소유를 이미 증명한 사람에게만
     * 도달하며, 자기 번호로 가입했는지 여부는 본인이 알 자격이 있는 사실이다.
     */
    public static ApiException accountNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND",
                "이 번호로 가입한 계정이 없습니다.");
    }
```

- [ ] **Step 5: 서비스에 재설정을 더한다**

`AuthService`에 아래를 더한다. **가입 경로와 같은 두 트랜잭션 모양을 따른다** — 코드 불일치의 카운터 증가가 403과 함께 롤백되면 상한이 성립하지 않는다. `signUp`이 왜 `@Transactional` 대신 `TransactionTemplate` 두 블록인지 그 주석을 먼저 읽고 같은 이유를 여기에도 적용한다.

```java
    /**
     * 비밀번호 재설정. 번호 소유 증명만으로 바꾸고 그 회원의 세션을 전부 폐기한다
     * ({@code ACC-AUTH-008}).
     *
     * <p>토큰을 발급하지 않는다 — 클라이언트는 새 비밀번호로 로그인한다. {@link #signUp}과
     * 같은 이유로 토큰 발급 경로를 하나로 유지한다.
     *
     * <p>트랜잭션이 둘인 이유는 {@link #signUp}과 같다. 코드 불일치의 확인 상한 증가는
     * 403과 함께 롤백되면 안 된다.
     */
    public void resetPassword(PasswordResetRequest request) {
        if (Boolean.FALSE.equals(transactionTemplate.execute(
                status -> burnCheckUnlessCodeMatches(
                        request.phoneVerificationId(), request.code(),
                        VerificationPurpose.PASSWORD_RESET)))) {
            throw ApiException.of(ErrorCode.FORBIDDEN);
        }
        transactionTemplate.execute(status -> {
            applyPasswordReset(request);
            return null;
        });
    }

    private void applyPasswordReset(PasswordResetRequest request) {
        Instant now = Kst.now();
        PhoneVerification ticket = requireVerifiedTicket(
                request.phoneVerificationId(), request.code(),
                VerificationPurpose.PASSWORD_RESET, now);
        User user = userRepository
                .findByPhoneNumberAndPhoneVerifiedAtIsNotNull(ticket.getPhoneNumber())
                .orElseThrow(AuthErrors::accountNotFound);

        user.changePassword(passwordEncoder.encode(request.newPassword()));
        // 소진을 먼저 한다. revokeAllLive는 @Modifying(clearAutomatically = true)라
        // 영속성 컨텍스트를 비우고, 그 뒤에 ticket.consume을 부르면 분리된 엔터티를
        // 만져 소진이 조용히 사라진다.
        ticket.consume(now);
        sessionRepository.revokeAllLive(user.getId(), now);
    }
```

`burnCheckUnlessCodeMatches`와 `requireVerifiedSignupTicket`은 이미 있다. **둘 다 목적을 인자로 받도록 일반화한다** — 지금은 `SIGNUP`이 박혀 있다. 가입 쪽 호출은 `VerificationPurpose.SIGNUP`을 넘기도록 고치고, `requireVerifiedSignupTicket`은 `requireVerifiedTicket(Long, String, VerificationPurpose, Instant)`로 이름을 바꾼다. 동작은 그대로다 — 목적 불일치는 여전히 없는 id와 구분되지 않는 404다.

- [ ] **Step 6: 컨트롤러와 보안 설정을 고친다**

`AuthController`에 추가한다:

```java
    @PostMapping("/password-reset")
    @Operation(summary = "비밀번호 재설정",
            description = "휴대전화 소유를 증명한 인증 건으로 비밀번호를 바꾸고 그 회원의 세션을 모두 폐기합니다. 토큰은 발급하지 않으며 새 비밀번호로 로그인합니다.")
    public void resetPassword(@Valid @RequestBody PasswordResetRequest request) {
        authService.resetPassword(request);
    }
```

클래스 주석에서 "비밀번호 재설정"을 뺀다. 남는 문장은 이렇게 된다.

```
 * <p><b>이메일 인증·소셜 로그인·세션 목록 조회는 없다.</b> 빠뜨린 것이 아니라
 * 만들지 않기로 한 것이다(account-requirements.md §1.1). 그 경로 호출은 404다.
```

`SecurityConfig`의 `PUBLIC_POST`에 `"/api/auth/password-reset"`을 더한다. 로그인하지 못하는 사람이 부르는 경로다.

- [ ] **Step 7: 통과를 확인한다**

Run: 배포 서버에서 `./gradlew test --tests 'com.getit.account.AuthApiTest'` 그리고 전체 `./gradlew test`
Expected: 전부 통과. 기준선 632 + 신규 7.

- [ ] **Step 8: 커밋한다**

```bash
git add backend/
git commit -m "feat(account): 휴대전화 소유 증명으로 비밀번호를 재설정한다

번호만 입력받는다. 인증된 번호는 계정 하나에만 속하므로 번호로 회원이
유일하게 정해지고, 이메일까지 잊은 회원도 들어올 수 있다.

바꾸는 즉시 그 회원의 세션을 전부 폐기한다. 폐기하지 않으면 비밀번호를
바꾼 의미가 없다 — 훔친 쪽이 이미 쥔 리프레시 토큰으로 계속 들어온다.

토큰을 발급하지 않고 200만 준다. 가입과 같은 이유로 토큰 발급 경로를
하나로 유지한다.

트랜잭션을 둘로 나눈 것과 코드를 소유 증표로 쓰는 것은 가입 경로와 같은
모양이다. 불일치의 확인 상한 증가가 403과 함께 롤백되면 상한이 성립하지
않는다."
```

---

## Task 2: 규범 문서를 뒤집는다

앞선 작업이 일부러 남겨 둔 조항을 이제 뒤집는다. 이 태스크의 핵심은 삭제가 아니라 **뒤집은 이유를 남기는 것**이다.

**Files:**
- Modify: `docs/requirements/account-requirements.md`, `docs/api/account-api.md`, `docs/README.md`, `backend/CLAUDE.md`

**Interfaces:**
- Consumes: Task 1이 확정한 실제 동작
- Produces: 없음

- [ ] **Step 1: 요구사항을 고친다**

| 대상 | 변경 |
|---|---|
| §1.1 범위 밖 (15행 부근) | 목록에서 "비밀번호 재설정 흐름"만 뺀다. 소셜 로그인·이메일 인증·세션 목록·2단계 인증은 그대로 둔다 |
| §10 가정 A1 (327행 부근) | "비밀번호 재설정은 만들지 않는다"와 "비밀번호를 잊으면 되찾을 수 없으며 이는 수용한 한계다"를 **삭제하지 말고 뒤집은 기록으로 고쳐 쓴다.** 원래 판단(6주 제약, 추측성 기능 금지)과 그것을 뒤집은 근거(운영에서 계정 접근 불능이 실제로 발생했고, OCTOMO 도입으로 비용 없는 본인 확인 수단이 생겼다)를 함께 남긴다. 소셜 로그인·이메일 인증에 대한 A1의 판단은 유효하므로 지우지 않는다 |
| `ACC-AUTH-008` 신설 | 매니페스트 행과 §4 본문. 번호 소유 증명으로 재설정하고, 그 회원의 모든 세션을 폐기하며, 토큰을 발급하지 않는다 |
| §9 `AC-ACC-AUTH-008` 신설 | 매니페스트 ID 하나당 인수조건 한 행. 조건·행위·기대결과를 기존 행들의 형식으로 쓴다 |
| §2 액터 | 필요하면 손본다. 지금 목록에 "비로그인 방문자"가 있어 추가가 필요 없을 수 있다 — 확인하고 판단한다 |

`grep -rn 'ACC-AUTH-008' docs/`로 이미 인용하는 곳이 있는지 확인한다(설계 문서에 있을 수 있다).

- [ ] **Step 2: API 명세를 고친다**

`docs/api/account-api.md` §2에 `POST /api/auth/password-reset` 절을 신설한다. 기존 절들의 형식을 그대로 따른다 — 목적·액터·헤더·요청·검증표·응답·상태 선행조건·멱등성·부수 효과·오류표·요구사항 ID.

담을 것:

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | 본문 파싱 실패, 스키마에 없는 필드 |
| `FORBIDDEN` | 403 | `code`가 그 인증 건의 것과 다르다. 확인 상한을 1 태운다 |
| `PHONE_VERIFICATION_NOT_FOUND` | 404 | 그런 인증 건이 없거나 목적이 `PASSWORD_RESET`이 아니다 |
| `ACCOUNT_NOT_FOUND` | 404 | 그 번호로 가입한 계정이 없다 |
| `PHONE_NOT_VERIFIED` | 409 | 소유 확인 전 |
| `PHONE_CODE_DISCARDED` | 409 | 이미 소진된 인증 건 |
| `PHONE_CODE_EXPIRED` | 409 | 소유 확인 후 10분 경과 |
| `RATE_LIMITED` | 429 | 확인 상한 초과 |
| `VALIDATION_FAILED` | 422 | `newPassword` 8–72자 위반 |
| `INTERNAL_ERROR` | 500 | 그 밖 |

부수 효과에 **세션 일괄 폐기**를 명시하고, 토큰을 발급하지 않는 이유를 적는다. `ACCOUNT_NOT_FOUND`가 열거가 아닌 이유도 한 줄 남긴다.

문서 머리의 엔드포인트 개수를 실제 값으로 맞춘다(`grep -c '^### \(GET\|POST\|PATCH\|PUT\|DELETE\) /api/' docs/api/account-api.md`).

- [ ] **Step 3: 총계와 기준선을 맞춘다**

`docs/README.md`의 요구사항 총계와 `account` 행, 엔드포인트 총계와 `account-api` 행을 실제 값으로 고친다. 헤더가 표의 합과 같아야 한다. `backend/CLAUDE.md`의 테스트 기준선을 Task 1 실행 결과로 고친다.

- [ ] **Step 4: 문서 검증을 돌린다**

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

Expected: 전부 `mismatch=0`, 중복 경로 없음, 금지어는 기존 계획 문서가 이 명령 자체를 인용하는 3건뿐.

- [ ] **Step 5: 남은 인용을 쓸어낸다**

```bash
grep -rn '비밀번호를 되찾\|비밀번호 재설정.*없다\|재설정 흐름' docs/ backend/src/ frontend/src/
```

남은 곳을 전부 고친다. 코드 주석도 포함이다.

- [ ] **Step 6: 커밋한다**

```bash
git add docs/ backend/CLAUDE.md
git commit -m "docs(account): 비밀번호를 되찾을 수 없다는 결정을 뒤집는다

§1.1에서 비밀번호 재설정을 범위 밖 목록에서 빼고 ACC-AUTH-008을
신설했다. 가정 A1은 지우지 않고 뒤집은 기록으로 고쳐 썼다 — 원래 판단이
왜 그랬고 무엇이 바뀌어 뒤집었는지가 남아야, 다음 사람이 같은 논의를
처음부터 다시 하지 않는다.

뒤집은 근거는 둘이다. 6주 데모라는 전제와 달리 계정 접근 불능이 실제로
발생했고, OCTOMO 도입으로 비용 없는 본인 확인 수단이 생겼다."
```

---

## Task 3: 화면 — 재설정 페이지와 비밀번호 확인 입력

**Files:**
- Create: `frontend/src/pages/PasswordResetPage.tsx`, `frontend/src/pages/PasswordResetPage.test.tsx`
- Modify: `frontend/src/api/account.ts`, `frontend/src/pages/AuthPage.tsx`, `frontend/src/pages/AuthPage.test.tsx`, `frontend/src/App.tsx`, `frontend/src/AppShell/AppShell.tsx`

**Interfaces:**
- Consumes: Task 1의 `POST /api/auth/password-reset` `{phoneVerificationId, code, newPassword}` → `200`; 기존 `PhoneVerificationPanel`(`purpose` prop, `onVerified(id, code)`, `onInvalidated`)
- Produces: 없음

- [ ] **Step 1: API 클라이언트에 더한다**

`frontend/src/api/account.ts`:

```ts
  /** 비밀번호 재설정. 토큰이 필요 없고 응답 본문도 없다 — 새 비밀번호로 로그인한다. */
  resetPassword: (body: { phoneVerificationId: number; code: string; newPassword: string }) =>
    apiRequest<void>('/api/auth/password-reset', { method: 'POST', body }),
```

- [ ] **Step 2: 재설정 화면을 만든다**

`PasswordResetPage.tsx`. 상태는 둘이다.

**1단계 — 번호 인증.** `PhoneVerificationPanel`을 `purpose="PASSWORD_RESET"`으로 렌더링한다(토큰을 넘기지 않는다). `onVerified(id, code)`가 오면 그 쌍을 상태에 담고 2단계로 넘어간다. `onInvalidated`가 오면 쌍을 비우고 1단계로 되돌린다.

**2단계 — 새 비밀번호.** 비밀번호와 확인 두 칸. 둘이 다르면 제출을 막고 `'비밀번호가 일치하지 않습니다.'`를 확인 칸의 오류로 띄운다. 성공하면 `navigate('/login')`하고 로그인 화면에 `'비밀번호가 변경되었습니다. 새 비밀번호로 로그인해주세요.'`를 띄운다(`location.state`로 넘긴다).

`AuthPage`의 `errorMessages` 맵을 재사용하되 이 화면이 받을 수 있는 것만 추린다. `ACCOUNT_NOT_FOUND`는 `'이 번호로 가입한 계정이 없습니다. 회원가입을 진행해주세요.'`로 쓰고 가입 링크를 함께 보여준다 — 이 화면에 도달한 사람은 이미 번호 소유를 증명했으므로 그 안내가 유출이 아니다.

`PHONE_*` 오류를 받으면 1단계로 되돌리고 패널을 새로 마운트한다(`AuthPage`가 `panelKey`로 하는 것과 같은 방식이며 그 코드를 참고한다).

- [ ] **Step 3: 라우트와 크롬을 등록한다**

`App.tsx`에 `<Route path="/password-reset" element={<PasswordResetPage />} />`를 로그인·가입 라우트 옆에 넣는다. `AppShell.tsx`의 `chromeByRoute`에 한 줄 더한다 — **화면별 크롬은 그 표 한 곳에만 둔다**(`frontend/CLAUDE.md`). 로그인·가입과 같은 크롬을 쓴다.

- [ ] **Step 4: 로그인 화면에 링크를 놓는다**

`AuthPage`의 로그인 모드에 `'비밀번호를 잊으셨나요?'` 링크를 `/password-reset`으로 건다. 기존 하단 링크(`처음 오셨나요? 회원가입`)와 같은 형태를 쓴다.

- [ ] **Step 5: 가입에 비밀번호 확인을 넣는다**

`AuthPage`의 가입 모드에 확인 칸을 하나 더한다. 로그인 모드에는 넣지 않는다.

- 상태 `passwordConfirm`.
- 제출 시 `password !== passwordConfirm`이면 요청을 보내지 않고 확인 칸에 `'비밀번호가 일치하지 않습니다.'`를 띄운다.
- **서버로 보내지 않는다.** `accountApi.signup` 본문은 그대로다.

- [ ] **Step 6: 테스트를 쓴다**

`PasswordResetPage.test.tsx`가 덮을 것:

1. 처음에는 인증 패널만 보이고 비밀번호 칸이 없다.
2. 인증을 마치면 비밀번호 칸 둘이 나타난다.
3. 두 값이 다르면 `resetPassword`를 부르지 않고 오류를 띄운다.
4. 두 값이 같으면 `resetPassword`가 `{phoneVerificationId, code, newPassword}`로 불린다.
5. `ACCOUNT_NOT_FOUND`면 그 문구와 가입 링크가 보인다.
6. 성공하면 `/login`으로 이동한다.

`AuthPage.test.tsx`에 더할 것:

7. 가입에서 비밀번호와 확인이 다르면 `signup`이 불리지 않는다.
8. 로그인 모드에는 확인 칸이 없다.
9. 로그인 화면에 `/password-reset` 링크가 있다.

- [ ] **Step 7: 검사를 돌린다**

```bash
cd frontend && npm run lint && npm run test && npm run build
```

Expected: 전부 통과.

- [ ] **Step 8: 커밋한다**

```bash
git add frontend/
git commit -m "feat(frontend): 비밀번호 찾기 화면과 비밀번호 확인 입력

재설정 화면은 번호 인증 뒤에 새 비밀번호를 받는 두 단계다. 이메일을
묻지 않는다 — 인증된 번호로 계정이 유일하게 정해지고, 이메일까지 잊은
사람도 들어올 수 있다.

가입과 재설정에 비밀번호 확인 칸을 넣었다. 서버로 보내지 않는다.
오타를 막는 화면의 장치이지 서버가 판정할 계약이 아니며, 보내면 같은
규칙이 두 곳에 생겨 갈라진다."
```

---

## 실행 후 (사람이 판단한다)

- 개발 서버에서 실제 문자로 재설정 흐름을 한 번 돌려본다. 가입은 이미 실물로 확인했다.
- MR 제목 `feat(account): 비밀번호 찾기 [S15P21B105-119]`. 자동 CI가 없으므로 실행한 명령과 결과를 본문에 적는다.
