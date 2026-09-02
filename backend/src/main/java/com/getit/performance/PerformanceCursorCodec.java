package com.getit.performance;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.time.Kst;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.Base64;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

/** 공연 목록과 회차 목록의 정렬 키를 불투명 문자열로 변환한다. */
@Component
public class PerformanceCursorCodec {

    private static final String PERFORMANCE = "performance";
    private static final String SESSION = "session";

    private final ObjectMapper objectMapper;

    public PerformanceCursorCodec(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    private record Payload(String type, String value, Long id) {
    }

    public record PerformanceCursor(LocalDate startsOn, long id) {
    }

    public record SessionCursor(Instant startsAt, long id) {
    }

    public String encode(PerformanceCursor cursor) {
        return encode(new Payload(PERFORMANCE, cursor.startsOn().toString(), cursor.id()));
    }

    public String encode(SessionCursor cursor) {
        return encode(new Payload(SESSION, Kst.format(cursor.startsAt()), cursor.id()));
    }

    public PerformanceCursor decodePerformance(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        Payload payload = decode(raw, PERFORMANCE);
        try {
            return new PerformanceCursor(LocalDate.parse(payload.value()), payload.id());
        } catch (DateTimeParseException e) {
            throw malformedCursor();
        }
    }

    public SessionCursor decodeSession(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        Payload payload = decode(raw, SESSION);
        try {
            return new SessionCursor(OffsetDateTime.parse(payload.value()).toInstant(), payload.id());
        } catch (DateTimeParseException e) {
            throw malformedCursor();
        }
    }

    private String encode(Payload payload) {
        String json = objectMapper.writeValueAsString(payload);
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString(json.getBytes(StandardCharsets.UTF_8));
    }

    private Payload decode(String raw, String expectedType) {
        Payload payload;
        try {
            byte[] json = Base64.getUrlDecoder().decode(raw);
            payload = objectMapper.readValue(new String(json, StandardCharsets.UTF_8), Payload.class);
        } catch (IllegalArgumentException | JacksonException e) {
            throw malformedCursor();
        }
        if (payload == null
                || !expectedType.equals(payload.type())
                || payload.value() == null
                || payload.id() == null) {
            throw malformedCursor();
        }
        return payload;
    }

    private ApiException malformedCursor() {
        return ApiException.of(ErrorCode.MALFORMED_REQUEST);
    }
}
