package com.getit.common.security;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * JWT 설정. 비밀키는 설정 파일에 넣지 않고 환경 변수로 주입한다.
 *
 * @param secret          HS256 서명 키. 최소 32바이트여야 한다
 * @param issuer          토큰 발급자 식별자
 * @param accessTokenTtl  액세스 토큰 수명. 24시간이며 만료 전 개별 폐기 경로는 없다({@code ACC-AUTH-005})
 * @param refreshTokenTtl 리프레시 토큰 수명. 해시는 {@code user_session}에 저장한다(ERD §3.26)
 * @param clockSkew       만료 검사 허용 오차. Nimbus 기본값은 60초인데 액세스 토큰이 그만큼 더
 *                        사는 셈이라 5초로 줄인다. 0으로 두지 않는 이유는 배포 환경에서 노드 간
 *                        시계 차이로 정상 토큰이 튕기는 것을 막기 위해서다
 */
@ConfigurationProperties(prefix = "getit.jwt")
public record JwtProperties(
        String secret,
        String issuer,
        Duration accessTokenTtl,
        Duration refreshTokenTtl,
        Duration clockSkew) {

    public JwtProperties {
        if (secret == null || secret.getBytes(java.nio.charset.StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("getit.jwt.secret은 최소 32바이트여야 합니다.");
        }
        if (issuer == null || issuer.isBlank()) {
            issuer = "getit";
        }
        if (accessTokenTtl == null) {
            accessTokenTtl = Duration.ofHours(24);
        }
        if (refreshTokenTtl == null) {
            refreshTokenTtl = Duration.ofDays(14);
        }
        if (clockSkew == null) {
            clockSkew = Duration.ofSeconds(5);
        }
    }
}
