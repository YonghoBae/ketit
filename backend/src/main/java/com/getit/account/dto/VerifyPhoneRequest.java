package com.getit.account.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * 인증코드 제출.
 *
 * <p>숫자 6자 검증을 여기에 걸지 않는다 — §3은 형식 위반도 시도 횟수를 1 올린다고 규정하고,
 * 컨트롤러 진입 전에 Bean Validation이 끊으면 그 증가가 일어나지 않는다. 형식 판정은
 * 서비스가 한다.
 */
public record VerifyPhoneRequest(@NotBlank String code) {
}
