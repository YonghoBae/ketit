package com.getit.listing;

import com.getit.common.error.ApiException;
import com.getit.common.error.ClientRequestMessages;
import com.getit.common.error.ErrorCode;
import com.getit.common.error.FieldErrorItem;
import com.getit.listing.dto.RecentListingResponse;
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
 * {@code GET /api/home/recent-listings}. 공개 읽기이며 토큰 유무로 응답이 달라지지 않는다.
 * 전체 목록 탐색이 아니라 상위 N건의 홈 스냅샷이라 {@code cursor}·필터·정렬 파라미터를 받지 않는다.
 */
@RestController
@Tag(name = "홈", description = "홈 화면이 쓰는 공개 목록")
@SecurityRequirements
public class RecentListingController {

    private final RecentListingService service;

    public RecentListingController(RecentListingService service) {
        this.service = service;
    }

    @GetMapping("/api/home/recent-listings")
    @Operation(summary = "신규 티켓", description = "판매 가능한 매물을 등록 역순으로 최대 limit개. 더치 매물의 가격은 pricedAt 한 시각으로 계산합니다.")
    @Parameter(name = "limit", in = ParameterIn.QUERY, schema = @Schema(type = "integer", minimum = "1", maximum = "100", defaultValue = "5"))
    @Parameter(name = "cursor", in = ParameterIn.QUERY, schema = @Schema(type = "string"))
    public ResponseEntity<RecentListingResponse.Page> recentListings(
            @Parameter(hidden = true) @RequestParam Map<String, String> query, HttpServletRequest request) {
        if (query.keySet().stream().anyMatch(key -> !"limit".equals(key) && !"cursor".equals(key))
                || request.getParameterMap().values().stream().anyMatch(values -> values.length != 1)) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.recent(query.get("cursor"), limit(query.get("limit"))));
    }

    private static int limit(String raw) {
        if (raw == null) {
            return RecentListingService.DEFAULT_LIMIT;
        }
        try {
            int value = Integer.parseInt(raw);
            if (value < 1 || value > RecentListingService.MAX_LIMIT) {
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
