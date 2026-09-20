package com.getit.account;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/**
 * 키 유무에 따라 게이트웨이 빈이 생기는지 고정한다.
 *
 * <p><b>빈 문자열 경우가 이 클래스의 존재 이유다.</b> {@code @ConditionalOnProperty}는 빈
 * 문자열도 "설정됨"으로 세므로, 그걸 썼다면 키 없는 환경에서 빈이 살아나 매 호출이 401을 맞는다.
 */
class OctomoConfigConditionTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(OctomoConfig.class);

    @Test
    @DisplayName("키가 있으면 게이트웨이 빈이 생긴다")
    void createsClientWhenKeyPresent() {
        runner.withPropertyValues("getit.octomo.api-key=test-key",
                        "getit.octomo.base-url=https://example.test",
                        "getit.octomo.within-minutes=10")
                .run(context -> assertThat(context).hasSingleBean(OctomoClient.class));
    }

    @Test
    @DisplayName("키가 없으면 게이트웨이 빈이 없다")
    void noClientWhenKeyMissing() {
        runner.run(context -> assertThat(context).doesNotHaveBean(OctomoClient.class));
    }

    @Test
    @DisplayName("키가 빈 문자열이어도 게이트웨이 빈이 없다")
    void noClientWhenKeyBlank() {
        runner.withPropertyValues("getit.octomo.api-key=")
                .run(context -> assertThat(context).doesNotHaveBean(OctomoClient.class));
    }
}
