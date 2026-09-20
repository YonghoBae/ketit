package com.getit.search;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/search")
@Tag(name = "매물 검색", description = "공개 매물 검색과 실시간 필터 옵션")
@SecurityRequirements
public class SearchController {
    private final SearchService service;

    public SearchController(SearchService service) {
        this.service = service;
    }

    @GetMapping("/listings")
    @SearchFilterParameters
    @Operation(summary = "매물 검색", description = "AVAILABLE·숨김 아닌 매물을 단가 오름차순, 동가 평점 내림차순, ID 오름차순으로 검색합니다.")
    @Parameter(name = "sort", in = ParameterIn.QUERY, schema = @Schema(allowableValues = "PRICE_ASC", defaultValue = "PRICE_ASC"))
    @Parameter(name = "limit", in = ParameterIn.QUERY, schema = @Schema(type = "integer", minimum = "1", maximum = "100", defaultValue = "20"))
    @Parameter(name = "cursor", in = ParameterIn.QUERY, description = "이전 응답의 nextCursor")
    public SearchResponse.Page listings(@Parameter(hidden = true) @RequestParam Map<String, String> query, HttpServletRequest request) {
        rejectRepeatedKeys(request);
        SearchFilters filters = SearchQuery.filters(query, true);
        return service.search(filters, query.get("cursor"), SearchQuery.limit(query.get("limit")));
    }

    @GetMapping("/filter-options")
    @SearchFilterParameters
    @Operation(summary = "매물 필터 옵션 조회", description = "각 필터 자신을 제외한 나머지 조건으로 옵션과 건수를 집계합니다. 사라진 선택값은 해제합니다.")
    public ResponseEntity<SearchResponse.FilterOptions> options(@Parameter(hidden = true) @RequestParam Map<String, String> query,
            HttpServletRequest request) {
        rejectRepeatedKeys(request);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.options(SearchQuery.filters(query, false)));
    }

    private void rejectRepeatedKeys(HttpServletRequest request) {
        if (request.getParameterMap().values().stream().anyMatch(v -> v.length != 1)) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
    }
}
