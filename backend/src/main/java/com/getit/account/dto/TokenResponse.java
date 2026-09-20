package com.getit.account.dto;

import com.getit.common.security.Role;
import java.time.OffsetDateTime;

/**
 * 로그인·갱신의 응답. 형태의 정본은 docs/api/account-api.md §2다.
 *
 * <p>{@code expiresAt}은 발급 시각 + 24시간이고({@code ACC-AUTH-005}) 세션의 남은 수명과
 * 무관하게 매번 24시간이다. {@code refreshTokenExpiresAt}은 발급 시각 + 14일이다.
 *
 * <p>{@code refreshToken}은 응답에만 실리고 서버에는 해시만 남는다({@code ACC-AUTH-006}).
 */
public record TokenResponse(
        String accessToken,
        String tokenType,
        OffsetDateTime expiresAt,
        String refreshToken,
        OffsetDateTime refreshTokenExpiresAt,
        Long userId,
        Role role) {

    public static final String BEARER = "Bearer";
}
