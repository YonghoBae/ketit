package com.getit.common.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 토큰 발급·해석(trade-api.md §1.1).
 *
 * <p>해석 실패는 예외가 아니라 {@code null}이다 — 필터가 컨텍스트를 비운 채 통과시키고
 * 401·403 판정은 시큐리티가 하기 때문이다.
 */
class JwtTokenServiceTest {

    private static final String SECRET = "test-secret-key-that-is-long-enough-32";

    private final JwtTokenService service = new JwtTokenService(
            new JwtProperties(SECRET, "getit", Duration.ofMinutes(30), Duration.ofDays(14), null));

    @Test
    @DisplayName("액세스 토큰은 userId와 role을 그대로 싣고 돌아온다")
    void accessTokenRoundTrip() {
        String token = service.issueAccessToken(42L, Role.USER);

        AuthPrincipal principal = service.parseAccessToken(token);

        assertThat(principal).isNotNull();
        assertThat(principal.userId()).isEqualTo(42L);
        assertThat(principal.role()).isEqualTo(Role.USER);
        assertThat(principal.isAdmin()).isFalse();
    }

    @Test
    @DisplayName("ADMIN 역할이 보존된다")
    void adminRole() {
        AuthPrincipal principal = service.parseAccessToken(service.issueAccessToken(1L, Role.ADMIN));

        assertThat(principal.isAdmin()).isTrue();
        assertThat(principal.role().authority()).isEqualTo("ROLE_ADMIN");
    }

    @Test
    @DisplayName("리프레시 토큰으로 인증하려 하면 거부한다")
    void refreshTokenIsNotAnAccessToken() {
        String refresh = service.issueRefreshToken(42L, Role.USER);

        assertThat(service.parseAccessToken(refresh)).isNull();
        assertThat(service.parseRefreshToken(refresh)).isNotNull();
    }

    @Test
    @DisplayName("액세스 토큰으로 재발급을 시도하면 거부한다")
    void accessTokenIsNotARefreshToken() {
        String access = service.issueAccessToken(42L, Role.USER);

        assertThat(service.parseRefreshToken(access)).isNull();
    }

    @Test
    @DisplayName("서명이 다른 토큰은 해석하지 않는다")
    void foreignSignature() {
        JwtTokenService other = new JwtTokenService(
                new JwtProperties("another-secret-key-that-is-long-enough", "getit", null, null, null));

        String token = other.issueAccessToken(42L, Role.ADMIN);

        assertThat(service.parseAccessToken(token)).isNull();
    }

    @Test
    @DisplayName("발급자가 다른 토큰은 해석하지 않는다")
    void foreignIssuer() {
        JwtTokenService other = new JwtTokenService(
                new JwtProperties(SECRET, "somebody-else", null, null, null));

        // 서명 키는 같지만 iss가 다르다.
        assertThat(service.parseAccessToken(other.issueAccessToken(42L, Role.USER))).isNull();
    }

    @Test
    @DisplayName("변조된 토큰은 해석하지 않는다")
    void tampered() {
        String token = service.issueAccessToken(42L, Role.USER);

        assertThat(service.parseAccessToken(token + "x")).isNull();
        assertThat(service.parseAccessToken("not.a.token")).isNull();
    }

    @Test
    @DisplayName("만료된 토큰은 해석하지 않는다")
    void expired() throws InterruptedException {
        // 허용 오차를 0으로 두고 수명을 1초로 잡아 실제 만료를 지나가게 한다.
        // 운영 기본값(5초 오차)으로는 이 검증에 6초가 걸린다.
        JwtTokenService shortLived = new JwtTokenService(new JwtProperties(
                SECRET, "getit", Duration.ofSeconds(1), Duration.ofDays(1), Duration.ZERO));
        String token = shortLived.issueAccessToken(42L, Role.USER);

        assertThat(shortLived.parseAccessToken(token)).isNotNull();
        Thread.sleep(1_200);

        assertThat(shortLived.parseAccessToken(token)).isNull();
    }

    @Test
    @DisplayName("허용 오차 안이면 갓 만료된 토큰도 받는다")
    void withinClockSkew() {
        JwtTokenService skewed = new JwtTokenService(new JwtProperties(
                SECRET, "getit", Duration.ofSeconds(1), Duration.ofDays(1), Duration.ofMinutes(1)));

        assertThat(skewed.parseAccessToken(skewed.issueAccessToken(42L, Role.USER))).isNotNull();
    }

    @Test
    @DisplayName("짧은 비밀키는 기동 시점에 거부한다")
    void secretTooShort() {
        assertThatThrownBy(() -> new JwtProperties("short", "getit", null, null, null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("32");
    }
}
