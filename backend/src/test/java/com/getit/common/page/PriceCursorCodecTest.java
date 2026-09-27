package com.getit.common.page;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.getit.common.error.ApiException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.json.JsonMapper;

class PriceCursorCodecTest {
    private final PriceCursorCodec codec = new PriceCursorCodec(JsonMapper.builder().build());

    @Test
    void roundTripsScoreAndNullScore() {
        for (var cursor : java.util.List.of(new PriceCursorCodec.Cursor(50000, new BigDecimal("4.80"), 20L),
                new PriceCursorCodec.Cursor(0, null, 21L))) {
            var result = codec.decode(codec.encode(cursor));
            assertThat(result.unitPrice()).isEqualTo(cursor.unitPrice());
            assertThat(result.id()).isEqualTo(cursor.id());
            if (cursor.reviewScore() == null) assertThat(result.reviewScore()).isNull();
            else assertThat(result.reviewScore()).isEqualByComparingTo(cursor.reviewScore());
        }
        assertThat(codec.decode(null)).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {"null", "[]", "{}", "{\"unitPrice\":1,\"id\":1}",
            "{\"unitPrice\":-1,\"reviewScore\":null,\"id\":1}",
            "{\"unitPrice\":1.5,\"reviewScore\":null,\"id\":1}",
            "{\"unitPrice\":1,\"reviewScore\":6,\"id\":1}",
            "{\"unitPrice\":1,\"reviewScore\":-1,\"id\":1}",
            "{\"unitPrice\":1,\"reviewScore\":\"4.8\",\"id\":1}",
            "{\"unitPrice\":1,\"reviewScore\":null,\"id\":0}",
            "{\"unitPrice\":2147483648,\"reviewScore\":null,\"id\":1}",
            "{\"unitPrice\":1,\"reviewScore\":null,\"id\":9223372036854775808}"})
    void rejectsMalformedPayload(String json) {
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(json.getBytes(StandardCharsets.UTF_8));
        assertThatThrownBy(() -> codec.decode(raw)).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.code()).isEqualTo("MALFORMED_REQUEST"));
    }
}
