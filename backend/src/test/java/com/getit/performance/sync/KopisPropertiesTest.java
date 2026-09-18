package com.getit.performance.sync;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 적재 설정의 검증. 조회 기간 상한이 미래 전체 적재를 막던 자리라 여기서 고정한다
 * ({@code PERF-BATCH-010}).
 */
class KopisPropertiesTest {

    private KopisProperties valid() {
        KopisProperties properties = new KopisProperties();
        properties.setApiKey("test-key");
        properties.setDailyCallBudget(2000);
        properties.setPageSize(100);
        properties.setLookaheadDays(3650);
        properties.setRefreshLimit(200);
        properties.setRefreshHorizonDays(30);
        return properties;
    }

    @Test
    @DisplayName("조회 기간은 31일을 넘어도 된다 — 미래 전체를 한 번에 묻는다")
    void lookaheadIsNotCappedAtOneMonth() {
        assertThatCode(() -> valid().validate()).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("조회 기간이 음수면 거부한다")
    void negativeLookaheadRejected() {
        KopisProperties properties = valid();
        properties.setLookaheadDays(-1);
        assertThatThrownBy(properties::validate).isInstanceOf(IllegalStateException.class);
    }

    @Test
    @DisplayName("갱신 상한이 음수면 거부하고 0은 허용한다 — 0은 갱신을 끄는 값이다")
    void refreshLimitBounds() {
        KopisProperties zero = valid();
        zero.setRefreshLimit(0);
        assertThatCode(zero::validate).doesNotThrowAnyException();

        KopisProperties negative = valid();
        negative.setRefreshLimit(-1);
        assertThatThrownBy(negative::validate).isInstanceOf(IllegalStateException.class);
    }

    @Test
    @DisplayName("갱신 지평이 음수면 거부한다")
    void refreshHorizonBounds() {
        KopisProperties properties = valid();
        properties.setRefreshHorizonDays(-1);
        assertThatThrownBy(properties::validate).isInstanceOf(IllegalStateException.class);
    }
}
