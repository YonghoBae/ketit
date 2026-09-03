package com.getit.account.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * 인증코드 발송 요청. 검증 규칙의 정본은 docs/api/account-api.md §3이다.
 *
 * <p>번호 형식 위반은 422 {@code VALIDATION_FAILED}이고 아무 상태도 만들지 않으므로
 * 여기서 Bean Validation으로 잡는다. (코드 검증 쪽은 형식 위반도 시도 횟수를 올려야 해서
 * 서비스가 직접 판정한다 — {@code PhoneErrors.codeMalformed()}.)
 */
public record PhoneVerificationRequest(
        @NotBlank @Pattern(regexp = "\\d{10,11}", message = "휴대전화번호는 숫자 10~11자리입니다.")
        String phoneNumber) {
}
