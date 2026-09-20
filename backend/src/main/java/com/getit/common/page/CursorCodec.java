package com.getit.common.page;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.time.Kst;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.Base64;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

/**
 * 커서의 인코딩·디코딩. 클라이언트에게 커서는 불투명 문자열이다(trade-api.md §1.3).
 *
 * <p>내부 표현은 {@code {"createdAt":"2026-08-26T17:40:12+09:00","id":4821}}의 Base64URL이다.
 * 해석할 수 없는 커서는 400 {@code MALFORMED_REQUEST}다 — 422가 아니다.
 * 스키마에 있는 필드의 값 문제가 아니라 서버가 발급하지 않은 형식이기 때문이다.
 */
@Component
public class CursorCodec {

    private final ObjectMapper objectMapper;

    public CursorCodec(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    /** 커서의 직렬화 형태. 필드 이름과 순서가 곧 커서 형식이다. */
    private record Payload(String createdAt, Long id) {
    }

    public String encode(Cursor cursor) {
        String json = objectMapper.writeValueAsString(
                new Payload(Kst.format(cursor.createdAt()), cursor.id()));
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString(json.getBytes(StandardCharsets.UTF_8));
    }

    /** 마지막 항목이 있으면 커서를, 없으면 {@code null}을 만든다. */
    public String encodeOrNull(Cursor cursor) {
        return cursor == null ? null : encode(cursor);
    }

    /**
     * @param raw 클라이언트가 보낸 {@code cursor}. 생략됐으면 {@code null}
     * @return 디코딩된 커서. {@code raw}가 비어 있으면 {@code null}
     * @throws ApiException 해석할 수 없으면 400 {@code MALFORMED_REQUEST}
     */
    public Cursor decode(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        Payload payload;
        try {
            byte[] json = Base64.getUrlDecoder().decode(raw);
            payload = objectMapper.readValue(new String(json, StandardCharsets.UTF_8), Payload.class);
        } catch (IllegalArgumentException | JacksonException e) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
        if (payload == null || payload.createdAt() == null || payload.id() == null) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
        Instant createdAt;
        try {
            createdAt = OffsetDateTime.parse(payload.createdAt()).toInstant();
        } catch (DateTimeParseException e) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
        return new Cursor(createdAt, payload.id());
    }
}
