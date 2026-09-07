package com.getit.search;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.error.FieldErrorItem;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import tools.jackson.databind.JsonNode;

/** Coercion 없이 값 오류(422)와 미정의 필드(400)를 구분한다. */
public record SearchChatRequest(String query, int limit) {
    static SearchChatRequest parse(JsonNode body) {
        if (body == null || !body.isObject()
                || body.properties().stream().anyMatch(e -> !Set.of("query", "limit").contains(e.getKey()))) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
        JsonNode query = body.path("query");
        if (!query.isString() || query.asString().isBlank()
                || query.asString().codePointCount(0, query.asString().length()) > 200) {
            throw ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "CHAT_QUERY_INVALID", "검색 문장을 1~200자로 입력해 주세요.");
        }
        JsonNode limit = body.path("limit");
        if (!limit.isMissingNode() && (!limit.isIntegralNumber() || !limit.canConvertToInt())) {
            // 공통 검색의 limit 검증과 같은 오류 본문을 사용한다.
            throw ApiException.validation(List.of(new FieldErrorItem("limit", "VALIDATION_FAILED", "입력값을 확인해 주세요.")));
        }
        return new SearchChatRequest(query.asString(), limit.isMissingNode() ? 20 : SearchQuery.limit(limit.asString()));
    }
}
