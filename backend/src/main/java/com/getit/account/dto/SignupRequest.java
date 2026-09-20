package com.getit.account.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 회원가입 요청. 검증 규칙의 정본은 docs/api/account-api.md §2 signup이다.
 *
 * <p>위반은 422 {@code VALIDATION_FAILED}이고 {@code user}를 만들지 않는다
 * ({@code ACC-AUTH-001}). 스키마에 없는 필드가 실리면 400이다 — 그 판정은
 * {@code spring.jackson.deserialization.fail-on-unknown-properties}가 한다.
 *
 * <p>{@code code}는 그 인증 건의 발급 응답에 담겨 있던 값이다. id가 순차 BIGINT라 그것만으로는
 * 티켓의 소유를 증명하지 못한다 — 코드를 모르는 호출자가 남의 익은 티켓으로 가입해 그 번호를
 * 영구히 묶어 버리는 경로를 막는다. 불일치는 403이다.
 *
 * <p>{@code phoneVerificationId}는 소유 확인을 마친 {@code SIGNUP} 목적의 인증 건이어야 한다
 * ({@code ACC-AUTH-001}). 가입을 가볍게 유지한다는 원래 취지를 뒤집은 것인데, 비밀번호를
 * 되찾는 유일한 수단이 인증된 번호이기 때문이다 — 번호 없는 계정은 잠기면 열 방법이 없다.
 *
 * <p>{@code sellerStatus}·{@code reviewScore}·{@code role}을 요청으로 지정하는 필드는
 * <b>존재하지 않는다</b>. 권한 승격 경로를 만들지 않기 위한 것이다({@code ACC-AUTH-004}).
 */
public record SignupRequest(
        @NotBlank @Email @Size(max = 120) String email,
        @NotBlank @Size(min = 8, max = 72) String password,
        @NotBlank @Size(min = 1, max = 30) String nickname,
        @NotNull Long phoneVerificationId,
        @NotBlank String code) {
}
