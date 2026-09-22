package com.getit.account.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * 로그인 요청.
 *
 * <p>형식 검증을 이메일 형식까지 조이지 않는다 — 조이면 "형식이 틀린 이메일"이 422,
 * "없는 이메일"이 401로 갈려 계정 존재 여부를 유추할 수 있는 차이가 생긴다
 * ({@code ACC-AUTH-003}). 빈 값만 막고 나머지는 전부 같은 401로 보낸다.
 */
public record LoginRequest(@NotBlank(message = "이메일을 입력해 주세요.") String email,
        @NotBlank(message = "비밀번호를 입력해 주세요.") String password) {
}
