package com.getit.common.page;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/**
 * 커서 계약(trade-api.md §1.3).
 *
 * <p>핵심은 두 가지다. 서버가 발급한 커서는 왕복해야 하고,
 * <b>해석할 수 없는 커서는 422가 아니라 400</b>이어야 한다.
 */
class CursorCodecTest {

    private final CursorCodec codec = new CursorCodec(JsonMapper.builder().build());

    @Test
    @DisplayName("인코딩한 커서는 같은 (createdAt, id)로 되돌아온다")
    void roundTrip() {
        Cursor original = new Cursor(Instant.parse("2026-08-26T08:40:12Z"), 4821L);

        Cursor decoded = codec.decode(codec.encode(original));

        assertThat(decoded).isEqualTo(original);
    }

    @Test
    @DisplayName("커서는 KST 오프셋 JSON을 Base64URL로 감싼 값이다")
    void encodesDocumentedShape() {
        String encoded = codec.encode(new Cursor(Instant.parse("2026-08-26T08:40:12Z"), 4821L));

        String json = new String(Base64.getUrlDecoder().decode(encoded), StandardCharsets.UTF_8);

        // 문서 예시와 같은 형태: {"createdAt":"2026-08-26T17:40:12+09:00","id":4821}
        assertThat(json).contains("2026-08-26T17:40:12+09:00").contains("4821");
        // Base64URL은 패딩과 +/ 문자를 쓰지 않아야 쿼리 파라미터로 안전하다.
        assertThat(encoded).doesNotContain("=").doesNotContain("+").doesNotContain("/");
    }

    @Test
    @DisplayName("cursor 생략은 첫 페이지를 뜻하므로 null이다")
    void blankIsFirstPage() {
        assertThat(codec.decode(null)).isNull();
        assertThat(codec.decode("")).isNull();
        assertThat(codec.decode("   ")).isNull();
    }

    @Test
    @DisplayName("Base64가 아니면 400 MALFORMED_REQUEST")
    void notBase64() {
        assertThatThrownBy(() -> codec.decode("!!!not-base64!!!"))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).code())
                .isEqualTo(ErrorCode.MALFORMED_REQUEST.name());
    }

    @Test
    @DisplayName("Base64지만 JSON이 아니면 400")
    void notJson() {
        String garbage = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("not json at all".getBytes(StandardCharsets.UTF_8));

        assertThatThrownBy(() -> codec.decode(garbage))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).code())
                .isEqualTo(ErrorCode.MALFORMED_REQUEST.name());
    }

    @Test
    @DisplayName("필드가 빠졌거나 시각 형식이 아니면 400")
    void wrongPayload() {
        String missingId = encodeJson("{\"createdAt\":\"2026-08-26T17:40:12+09:00\"}");
        String badTime = encodeJson("{\"createdAt\":\"어제\",\"id\":1}");

        assertThatThrownBy(() -> codec.decode(missingId)).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> codec.decode(badTime)).isInstanceOf(ApiException.class);
    }

    @Test
    @DisplayName("마지막 페이지의 nextCursor는 null이다")
    void encodeOrNull() {
        assertThat(codec.encodeOrNull(null)).isNull();
        assertThat(codec.encodeOrNull(new Cursor(Instant.now(), 1L))).isNotNull();
    }

    private static String encodeJson(String json) {
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString(json.getBytes(StandardCharsets.UTF_8));
    }
}
