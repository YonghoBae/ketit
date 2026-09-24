package com.getit.listing;

import com.getit.common.error.ApiException;
import com.getit.common.error.ClientRequestMessages;
import com.getit.common.error.ErrorCode;
import com.getit.common.error.FieldErrorItem;
import com.getit.common.security.CurrentUserProvider;
import com.getit.listing.dto.HomeDutchResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code GET /api/home/dutch-listings}. 공개 읽기다. 유효한 토큰이 있으면 그 사용자가 판매자인 매물을 뺀다
 * ({@code LIST-HOME-003}) — 홈은 사러 온 사람이 보는 목록이다.
 *
 * <p>{@code limit}과 {@code cursor}만 받는다. 홈 구획은 상위 N건만 쓰고 전체보기 화면은 커서로 끝까지
 * 이어 받는다 — 같은 엔드포인트가 같은 정렬로 둘 다 답한다. 필터·정렬 파라미터는 여전히 받지 않는다:
 * 조건을 걸어 매물을 고르는 경로는 {@code GET /api/search/listings}가 맡는다.
 */
@RestController
@Tag(name = "홈", description = "홈 화면이 쓰는 공개 목록")
@SecurityRequirements
public class HomeDutchController {

    private final HomeDutchService service;
    private final CurrentUserProvider currentUser;

    public HomeDutchController(HomeDutchService service, CurrentUserProvider currentUser) {
        this.service = service;
        this.currentUser = currentUser;
    }

    @GetMapping("/api/home/dutch-listings")
    @Operation(summary = "자동인하 티켓", description = "판매 가능한 활성 더치 매물을 현재가 오름차순으로 최대 limit개. 모든 항목의 가격은 pricedAt 한 시각으로 계산합니다.")
    @Parameter(name = "limit", in = ParameterIn.QUERY, schema = @Schema(type = "integer", minimum = "1", maximum = "100", defaultValue = "3"))
    @Parameter(name = "cursor", in = ParameterIn.QUERY, schema = @Schema(type = "string"))
    public ResponseEntity<HomeDutchResponse.Page> dutchListings(
            @Parameter(hidden = true) @RequestParam Map<String, String> query, HttpServletRequest request) {
        if (query.keySet().stream().anyMatch(key -> !"limit".equals(key) && !"cursor".equals(key))
                || request.getParameterMap().values().stream().anyMatch(values -> values.length != 1)) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
        var principal = currentUser.findPrincipal();
        Long viewerId = principal == null ? null : principal.userId();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.sellable(query.get("cursor"), limit(query.get("limit")), viewerId));
    }

    private static int limit(String raw) {
        if (raw == null) {
            return HomeDutchService.DEFAULT_LIMIT;
        }
        try {
            int value = Integer.parseInt(raw);
            if (value < 1 || value > HomeDutchService.MAX_LIMIT) {
                throw invalidLimit();
            }
            return value;
        } catch (NumberFormatException e) {
            throw invalidLimit();
        }
    }

    private static ApiException invalidLimit() {
        return ApiException.validation(List.of(new FieldErrorItem("limit", "VALIDATION_FAILED", ClientRequestMessages.LIST_RELOAD)));
    }
}
