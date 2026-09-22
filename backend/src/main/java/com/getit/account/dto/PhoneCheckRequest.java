package com.getit.account.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * 인증 확인 요청. 계약의 정본은 docs/api/account-api.md §3이다.
 *
 * <p><b>코드가 티켓의 소유 증표다.</b> {@code phoneVerificationId}는 순차 BIGINT라 남의 것을
 * 쉽게 맞힐 수 있고, 발급 응답을 받은 사람만 아는 값은 코드뿐이다. 그래서 확인은 id만으로는
 * 진행되지 않는다 — 불일치는 403이다.
 *
 * @param code 발급 응답의 {@code code} 원문. 접두사를 포함한 본문 전체다
 */
public record PhoneCheckRequest(@NotBlank(message = "인증 문자로 받은 코드를 입력해 주세요.") String code) {
}
