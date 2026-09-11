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
