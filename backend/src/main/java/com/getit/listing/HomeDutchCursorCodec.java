package com.getit.listing;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

/**
 * 홈 더치 목록({@code GET /api/home/dutch-listings})의 커서. 정렬이
 * {@code (최저가 도달 여부 ASC, 유효단가 ASC, review_score DESC, id ASC)}이므로 그 네 값을 싣는다
 * ({@code LIST-DUTCH-008} · {@code LIST-DUTCH-009}).
 *
 * <p><b>왜 {@link com.getit.common.page.PriceCursorCodec}을 쓰지 않는가.</b> 원래 이 목록은 검색과
 * 정렬 3단이 같아 그 코덱을 함께 썼다. {@code LIST-DUTCH-008}에 "내려가는 중 먼저" 한 단이 앞에
 * 붙으면서 정렬이 갈라졌고, 커서도 4중값이 되어 더는 같은 것을 쓸 수 없다. 검색은 3중값 그대로이므로
 * 그 코덱은 건드리지 않는다 — 두 목록의 정렬 축이 다르면 커서도 다른 것이 이 리포의 규칙이다
 * ({@code common.page.CursorCodec}이 {@code (created_at, id)} 2중값인 것과 같은 이유).
 *
 * <p>불투명한 값이다. 형식이 조금이라도 어긋나면 {@code 400 MALFORMED_REQUEST}로 막는다 — 커서를
 * 손으로 만들어 보내는 경로를 열어 두면 keyset 조건이 깨져 같은 행이 두 번 실리거나 건너뛴다.
 */
@Component
public class HomeDutchCursorCodec {
    private static final int MAX_RAW_LENGTH = 1024;

    private final ObjectMapper mapper;

    public HomeDutchCursorCodec(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    public record Cursor(boolean atFloor, Integer unitPrice, BigDecimal reviewScore, Long id) {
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
            if (raw.length() > MAX_RAW_LENGTH) {
                throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
            }
            var tree = mapper.readTree(Base64.getUrlDecoder().decode(raw));
            if (!tree.isObject() || tree.size() != 4 || !tree.has("reviewScore")
                    || !tree.path("atFloor").isBoolean()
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
