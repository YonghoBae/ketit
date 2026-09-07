package com.getit.offer;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import org.springframework.stereotype.Component;

/** 금액 DESC, 생성 시각 ASC, ID ASC와 사용자·필터 범위를 함께 보존한다. */
@Component
class OfferCursorCodec {
    record Position(int price, Instant createdAt, long id) { }

    String encode(String scope, Position position) {
        String value = "offer-v1|" + scope + "|" + position.price() + "|" + position.createdAt() + "|" + position.id();
        return Base64.getUrlEncoder().withoutPadding().encodeToString(value.getBytes(StandardCharsets.UTF_8));
    }

    Position decode(String cursor, String scope) {
        if (cursor == null) { return null; }
        try {
            if (cursor.isBlank() || cursor.length() > 1024) { throw new IllegalArgumentException(); }
            String[] values = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8).split("\\|", -1);
            if (values.length != 5 || !"offer-v1".equals(values[0]) || !scope.equals(values[1])) {
                throw new IllegalArgumentException();
            }
            Position result = new Position(Integer.parseInt(values[2]), Instant.parse(values[3]), Long.parseLong(values[4]));
            if (result.price() < 0 || result.id() < 1) { throw new IllegalArgumentException(); }
            return result;
        } catch (RuntimeException e) {
            throw OfferErrors.malformed();
        }
    }
}
