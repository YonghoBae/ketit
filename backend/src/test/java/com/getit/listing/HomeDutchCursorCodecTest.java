package com.getit.listing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.getit.common.error.ApiException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.json.JsonMapper;

/** LIST-DUTCH-009: 정렬 네 단을 그대로 실어야 경계에서 한 행이 건너뛰거나 두 번 실리지 않는다. */
class HomeDutchCursorCodecTest {
    private final HomeDutchCursorCodec codec = new HomeDutchCursorCodec(JsonMapper.builder().build());

    @Test
    void roundTripsBothFloorStatesAndNullScore() {
        for (var cursor : List.of(new HomeDutchCursorCodec.Cursor(false, 50000, new BigDecimal("4.80"), 20L),
                new HomeDutchCursorCodec.Cursor(true, 0, null, 21L))) {
            var result = codec.decode(codec.encode(cursor));
            assertThat(result.atFloor()).isEqualTo(cursor.atFloor());
            assertThat(result.unitPrice()).isEqualTo(cursor.unitPrice());
            assertThat(result.id()).isEqualTo(cursor.id());
            if (cursor.reviewScore() == null) {
                assertThat(result.reviewScore()).isNull();
            } else {
                assertThat(result.reviewScore()).isEqualByComparingTo(cursor.reviewScore());
            }
        }
        assertThat(codec.decode(null)).isNull();
    }

    /**
     * 검색의 3중값 커서를 이 목록에 그대로 넣으면 막혀야 한다. 정렬 축이 다른데 통과시키면
     * 맨 앞 단({@code atFloor}) 없이 keyset 조건이 만들어져 바닥에 닿은 매물이 통째로 새거나 빠진다.
     */
    @Test
    void rejectsTheThreeValuePriceCursorUsedBySearch() {
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(
                "{\"unitPrice\":50000,\"reviewScore\":null,\"id\":20}".getBytes(StandardCharsets.UTF_8));
        assertThatThrownBy(() -> codec.decode(raw)).isInstanceOf(ApiException.class);
    }

    @ParameterizedTest
    @ValueSource(strings = {"null", "[]", "{}",
            "{\"atFloor\":false,\"unitPrice\":1,\"id\":1}",
            "{\"atFloor\":\"false\",\"unitPrice\":1,\"reviewScore\":null,\"id\":1}",
            "{\"atFloor\":false,\"unitPrice\":-1,\"reviewScore\":null,\"id\":1}",
            "{\"atFloor\":false,\"unitPrice\":1.5,\"reviewScore\":null,\"id\":1}",
            "{\"atFloor\":false,\"unitPrice\":1,\"reviewScore\":6,\"id\":1}",
            "{\"atFloor\":false,\"unitPrice\":1,\"reviewScore\":-1,\"id\":1}",
            "{\"atFloor\":false,\"unitPrice\":1,\"reviewScore\":\"4.8\",\"id\":1}",
            "{\"atFloor\":false,\"unitPrice\":1,\"reviewScore\":null,\"id\":0}",
            "{\"atFloor\":false,\"unitPrice\":2147483648,\"reviewScore\":null,\"id\":1}"})
    void rejectsMalformedShapes(String json) {
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(json.getBytes(StandardCharsets.UTF_8));
        assertThatThrownBy(() -> codec.decode(raw)).isInstanceOf(ApiException.class);
    }

    @Test
    void rejectsNonBase64AndOversizedInput() {
        assertThatThrownBy(() -> codec.decode("!!not-base64!!")).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> codec.decode("A".repeat(1025))).isInstanceOf(ApiException.class);
    }
}
