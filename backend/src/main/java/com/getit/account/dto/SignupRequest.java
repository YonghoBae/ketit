package com.getit.account.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * 회원가입 요청. 검증 규칙의 정본은 docs/api/account-api.md §2 signup이다.
 *
 * <p>위반은 422 {@code VALIDATION_FAILED}이고 {@code user}를 만들지 않는다
 * ({@code ACC-AUTH-001}). 스키마에 없는 필드가 실리면 400이다 — 그 판정은
 * {@code spring.jackson.deserialization.fail-on-unknown-properties}가 한다.
 *
 * <p>{@code sellerStatus}·{@code reviewScore}·{@code role}을 요청으로 지정하는 필드는
 * <b>존재하지 않는다</b>. 권한 승격 경로를 만들지 않기 위한 것이다({@code ACC-AUTH-004}).
 */
public record SignupRequest(
        @NotBlank @Email @Size(max = 120) String email,
        @NotBlank @Size(min = 8, max = 72) String password,
        @NotBlank @Size(min = 1, max = 30) String nickname) {
}
