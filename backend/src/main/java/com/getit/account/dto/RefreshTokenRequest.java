package com.getit.account.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * 갱신·로그아웃 요청. 리프레시 토큰 자체가 세션을 특정하므로 사용자 식별 파라미터가 없다
 * (account-api.md §2 refresh·logout).
 */
public record RefreshTokenRequest(@NotBlank String refreshToken) {
}
