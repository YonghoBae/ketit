package com.getit.finance.ssafy;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.env.SystemEnvironmentPropertySource;

/**
 * SSAFY 키의 <b>환경 변수 이름</b>을 고정한다. 계약은 {@code backend/.env.example}이다.
 *
 * <p>{@code com.getit.account.SolapiEnvVarNameTest}와 같은 이유로 존재한다 — 이름이 한 토막만
 * 어긋나면 오류가 나지 않고 {@code ContractStubConfig}의 스텁이 조용히 남는다. 그러면 계좌
 * 인증이 500으로 죽고, 원인이 "구현이 없다"로 보인다. 실제로 그 상태를 배포 서버에서 겪었다.
 *
 * <p>{@link SystemEnvironmentPropertySource}로 진짜 환경 변수와 같은 경로를 태운다 —
 * 대문자·언더스코어를 프로퍼티 이름으로 잇는 로직이 그 클래스 안에 있기 때문이다. 솔라피
 * 쪽은 스프링 컨텍스트를 띄우지만 여기서는 {@link Binder}만 쓴다. 검증 대상이 이름 변환이고,
 * 그것만 보면 Testcontainers(도커)가 필요 없다.
 */
class SsafyEnvVarNameTest {

    @Test
    @DisplayName("GETIT_SSAFY_* 환경 변수가 getit.ssafy 프로퍼티로 이어진다 (.env.example)")
    void envVarNamesBindProperties() {
        StandardEnvironment environment = new StandardEnvironment();
        environment.getPropertySources().addFirst(
                new SystemEnvironmentPropertySource("test-env", Map.of(
                        "GETIT_SSAFY_API_KEY", "apikey00000000000000000000000000",
                        "GETIT_SSAFY_PLATFORM_USER_KEY", "platform-user-key",
                        "GETIT_SSAFY_PLATFORM_ACCOUNT_NO", "0019999999999")));

        SsafyProperties properties = Binder.get(environment)
                .bind("getit.ssafy", SsafyProperties.class)
                .orElseThrow(() -> new AssertionError("getit.ssafy가 바인딩되지 않았다"));

        assertThat(properties.apiKey()).isEqualTo("apikey00000000000000000000000000");
        assertThat(properties.platformUserKey()).isEqualTo("platform-user-key");
        assertThat(properties.platformAccountNo()).isEqualTo("0019999999999");
    }

    @Test
    @DisplayName("base URL을 주지 않으면 제공자 운영 URL을 쓴다")
    void baseUrlDefaults() {
        SsafyProperties properties = new SsafyProperties("key", null, null, null, null);

        assertThat(properties.baseUrl()).isEqualTo(SsafyProperties.DEFAULT_BASE_URL);
    }
}
