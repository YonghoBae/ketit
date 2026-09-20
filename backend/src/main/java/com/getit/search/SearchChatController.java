package com.getit.search;

import com.getit.common.security.CurrentUserProvider;
import com.getit.common.web.QueryParameters;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

/**
 * {@code POST /api/search/chat}. 정본은 search-api.md §5다.
 *
 * <p>검색 두 개와 달리 인증이 필요하다(§7) — 요청 한 번이 외부 유료 모델 호출 한 번이라 제한을 걸 사용자가
 * 있어야 한다. 대화 식별자도 커서도 받지 않는다({@code SRCH-BOT-011}).
 */
@RestController
@Tag(name = "검색 챗봇", description = "한국어 문장을 검색 조건으로 바꿔 같은 검색 서비스를 호출합니다")
public class SearchChatController {

    private final SearchChatService service;
    private final CurrentUserProvider users;

    public SearchChatController(SearchChatService service, CurrentUserProvider users) {
        this.service = service;
        this.users = users;
    }

    @PostMapping(value = "/api/search/chat", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "검색 챗봇", description = "예: {\"query\":\"이번 주말 아이유 VIP 1층 연석 2장\",\"limit\":20}. 필터 칩·미지원 표현·검색 결과를 한 응답에 담습니다.")
    public SearchChatResponse chat(@RequestBody JsonNode body, HttpServletRequest request) {
        QueryParameters.requireOnly(request);
        long userId = users.requireUserId();
        // 길이·형식 검증이 모델 호출보다 먼저다(SRCH-BOT-003).
        SearchChatRequest parsed = SearchChatRequest.parse(body);
        return service.chat(userId, parsed, Instant.now());
    }
}
