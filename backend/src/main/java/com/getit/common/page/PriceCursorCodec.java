package com.getit.common.page;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

/**
 * 유효단가 기준 목록의 커서. 정렬이 {@code (유효단가 ASC, review_score DESC, id ASC)}인 목록이
 * 쓴다 — 지금은 검색({@code GET /api/search/listings})뿐이다.
 *
 * <p>홈 더치 목록({@code GET /api/home/dutch-listings})도 잠시 같이 썼다. {@code LIST-DUTCH-008}에
 * "내려가는 중 먼저" 한 단이 정렬 맨 앞에 붙으면서 갈라졌고 {@link com.getit.listing.HomeDutchCursorCodec}
 * 4중값으로 옮겼다. 이 클래스는 검색의 3중값 그대로다.
 *
 * <p>{@code common.page.CursorCodec}과 별개다. 그쪽은 {@code (created_at, id)} 2중값이고(trade-api.md §1.3)
 * 이쪽은 3중값이다. 정렬 축이 다르면 커서도 다르다.
 *
 * <p>원래 {@code com.getit.search.SearchCursorCodec}이었다. 홈 더치 목록이 같은 정렬로 페이지를
 * 넘기게 되면서 옮겼다 — {@code listing}이 {@code search}를 import하면 패키지 순환이 된다.
 */
@Component
public class PriceCursorCodec {
    private final ObjectMapper mapper;

    public PriceCursorCodec(ObjectMapper mapper) {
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
