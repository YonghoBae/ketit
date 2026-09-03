package com.getit.search;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

@Component
public class SearchCursorCodec {
    private final ObjectMapper mapper;

    public SearchCursorCodec(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    public record Cursor(Integer unitPrice, BigDecimal reviewScore, Long id) {
    }

    public String encode(Cursor cursor) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(
                mapper.writeValueAsString(cursor).getBytes(StandardCharsets.UTF_8));
    }

    public Cursor decode(String raw) {
        if (raw == null) {
            return null;
        }
        try {
            if (raw.length() > 1024) {
                throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
            }
            var tree = mapper.readTree(Base64.getUrlDecoder().decode(raw));
            if (!tree.isObject() || tree.size() != 3 || !tree.has("reviewScore")
                    || !tree.path("unitPrice").isIntegralNumber() || !tree.path("unitPrice").canConvertToInt()
                    || !tree.path("id").isIntegralNumber() || !tree.path("id").canConvertToLong()
                    || !(tree.path("reviewScore").isNull() || tree.path("reviewScore").isNumber())) {
                throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
            }
            Cursor cursor = mapper.treeToValue(tree, Cursor.class);
            if (cursor.unitPrice() < 0 || cursor.id() <= 0 || (cursor.reviewScore() != null
                    && (cursor.reviewScore().signum() < 0 || cursor.reviewScore().compareTo(BigDecimal.valueOf(5)) > 0))) {
                throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
            }
            return cursor;
        } catch (IllegalArgumentException | JacksonException e) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
    }
}
