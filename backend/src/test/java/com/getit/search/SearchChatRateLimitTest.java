package com.getit.search;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class SearchChatRateLimitTest {

    @Test
    void limitsEachUserToTenCallsPerSlidingMinute() {
        SearchChatRateLimit limit = new SearchChatRateLimit();
        Instant start = Instant.parse("2026-09-07T00:00:00Z");
        for (int i = 0; i < SearchChatRateLimit.LIMIT_PER_MINUTE; i++) {
            limit.acquire(1L, start.plusSeconds(i));
        }

        assertThatThrownBy(() -> limit.acquire(1L, start.plusSeconds(30)))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo(ErrorCode.RATE_LIMITED.name()));
        // 다른 사용자는 영향이 없고, 창이 지나면 같은 사용자도 다시 통과한다.
        limit.acquire(2L, start.plusSeconds(30));
        limit.acquire(1L, start.plusSeconds(61));
    }
}
