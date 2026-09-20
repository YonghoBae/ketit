package com.getit.chat;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import org.springframework.stereotype.Component;

/** 검색 범위·방향을 함께 묶어 다른 방/사용자/필터의 커서 재사용을 거절한다. */
@Component
class ChatCursorCodec {
    record Position(Instant time, long id, long roomId) { }

    String encode(String scope, Position position) {
        String value = "chat-v1|" + scope + "|" + position.time() + "|" + position.id() + "|" + position.roomId();
        return Base64.getUrlEncoder().withoutPadding().encodeToString(value.getBytes(StandardCharsets.UTF_8));
    }

    Position decode(String cursor, String scope) {
        if (cursor == null) {
            return null;
        }
        try {
            if (cursor.isBlank() || cursor.length() > 1024) {
                throw new IllegalArgumentException();
            }
            String[] values = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8).split("\\|", -1);
            if (values.length != 5 || !"chat-v1".equals(values[0]) || !scope.equals(values[1])) {
                throw new IllegalArgumentException();
            }
            Position position = new Position(Instant.parse(values[2]), Long.parseLong(values[3]), Long.parseLong(values[4]));
            if (position.id() < 1 || position.roomId() < 1) {
                throw new IllegalArgumentException();
            }
            return position;
        } catch (RuntimeException e) {
            throw ChatErrors.malformed();
        }
    }
}
