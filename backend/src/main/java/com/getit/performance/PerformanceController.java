package com.getit.performance;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.page.CursorPage;
import com.getit.performance.dto.PerformanceDetailResponse;
import com.getit.performance.dto.PerformanceSummaryResponse;
import com.getit.performance.dto.PopularPerformanceResponse;
import com.getit.performance.dto.SeatGradeResponse;
import com.getit.performance.dto.SessionResponse;
import com.getit.search.SearchResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Set;
import com.getit.common.security.CurrentUserProvider;
import java.time.Instant;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 공연 카탈로그 API. 계약의 정본은 docs/api/performance-catalog-api.md다.
 *
 * <p>공개 읽기다 — 토큰이 없어도 401이 아니다. 허용 목록은
 * {@link com.getit.common.security.SecurityConfig}가 갖고 있다.
 *
 * <p>컨트롤러는 요청 DTO 검증과 응답 DTO 변환만 한다. 도메인 규칙은 서비스에 둔다
 * (backend-spring-convention.md §7). 오류 응답은 만들지 않는다 —
 * {@link com.getit.common.error.GlobalExceptionHandler} 한 곳이 만든다.
 *
 * <p>{@code performanceId}가 정수가 아니면 스프링이 {@code MethodArgumentTypeMismatchException}을
 * 던지고 공통 핸들러가 400 {@code MALFORMED_REQUEST}로 바꾼다. 여기서 따로 검사하지 않는다.
 */
@RestController
@RequestMapping("/api/performances")
@Tag(name = "공연 카탈로그", description = "공연·좌석등급·회차 공개 조회 API")
@SecurityRequirements
public class PerformanceController {

    private static final Set<String> LIST_QUERY_PARAMETERS =
            Set.of("q", "genre", "startsFrom", "startsTo", "hasAvailableListings", "cursor", "limit");
    private static final Set<String> SESSION_QUERY_PARAMETERS =
            Set.of("upcomingOnly", "cursor", "limit");
    // PERF-BROWSE-002: 좌석등급·수량·연석 같은 검색 전용 필터는 여기 없다. 보내면 400이다.
    private static final Set<String> LISTING_QUERY_PARAMETERS =
            Set.of("sessionId", "cursor", "limit");

    private static final Set<String> POPULAR_QUERY_PARAMETERS = Set.of("limit");

    private final PerformanceService performanceService;
    private final PerformanceViewService viewService;
    private final CurrentUserProvider currentUser;

    public PerformanceController(PerformanceService performanceService, PerformanceViewService viewService,
            CurrentUserProvider currentUser) {
        this.performanceService = performanceService;
        this.viewService = viewService;
        this.currentUser = currentUser;
    }

    @GetMapping
    @Operation(summary = "공연 목록 조회", description = "공연명·장르·기간으로 적재된 공연을 검색합니다.")
    public CursorPage<PerformanceSummaryResponse> getPerformances(
            @Parameter(description = "공연명 부분 일치, 1~100자")
            @RequestParam(required = false) String q,
            @Parameter(description = "장르 완전 일치")
            @RequestParam(required = false) String genre,
            @Parameter(description = "공연 기간 겹침 시작일, YYYY-MM-DD")
            @RequestParam(required = false) String startsFrom,
            @Parameter(description = "공연 기간 겹침 종료일, YYYY-MM-DD")
            @RequestParam(required = false) String startsTo,
            @Parameter(description = "true이면 구매 가능한 매물이 있는 공연만 조회", example = "false")
            @RequestParam(required = false) String hasAvailableListings,
            @Parameter(description = "이전 응답의 불투명 커서")
            @RequestParam(required = false) String cursor,
            @Parameter(description = "조회 개수, 기본 20·최대 100", example = "20")
            @RequestParam(required = false) String limit,
            HttpServletRequest request) {
        requireOnly(request, LIST_QUERY_PARAMETERS);
        return performanceService.getPerformances(
                q, genre, startsFrom, startsTo, hasAvailableListings, cursor, limit);
    }

    @GetMapping("/{performanceId}")
    @Operation(summary = "공연 상세 조회")
    public PerformanceDetailResponse getPerformance(
            @Parameter(description = "공연 식별자", required = true)
            @PathVariable Long performanceId,
            HttpServletRequest request) {
        requireOnly(request, Set.of());
        return performanceService.getDetail(performanceId);
    }

    @GetMapping("/{performanceId}/seat-grades")
    @Operation(summary = "좌석 등급·정가 조회")
    public SeatGradeResponse getSeatGrades(
            @Parameter(description = "공연 식별자", required = true)
            @PathVariable Long performanceId,
            HttpServletRequest request) {
        requireOnly(request, Set.of());
        return performanceService.getSeatGrades(performanceId);
    }

    @GetMapping("/{performanceId}/sessions")
    @Operation(summary = "공연 회차 조회", description = "판매자가 매물을 등록하며 생성된 회차를 조회합니다.")
    public CursorPage<SessionResponse> getSessions(
            @Parameter(description = "공연 식별자", required = true)
            @PathVariable Long performanceId,
            @Parameter(description = "true이면 현재 이후 회차만 조회", example = "false")
            @RequestParam(required = false) String upcomingOnly,
            @Parameter(description = "이전 응답의 불투명 커서")
            @RequestParam(required = false) String cursor,
            @Parameter(description = "조회 개수, 기본 20·최대 100", example = "20")
            @RequestParam(required = false) String limit,
            HttpServletRequest request) {
        requireOnly(request, SESSION_QUERY_PARAMETERS);
        return performanceService.getSessions(performanceId, upcomingOnly, cursor, limit);
    }

    /**
     * 조회 기록({@code PERF-VIEW-001}). 경로가 {@code /api/performances/*}의 공개 목록에
     * 걸리지만 그 목록은 GET만이므로 이 POST는 인증이 필요하다.
     */
    @PostMapping("/{performanceId}/views")
    @Operation(summary = "공연 조회 기록", description = "인기 목록의 근거가 되는 조회를 기록합니다. 같은 회원·공연은 한 시간에 한 번만 셉니다.")
    public ResponseEntity<Void> recordView(
            @Parameter(description = "공연 식별자", required = true)
            @PathVariable Long performanceId) {
        viewService.record(currentUser.requireUserId(), performanceId, Instant.now());
        // 중복이었는지 알리지 않는다 — 호출자가 그 사실로 할 일이 없다.
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/popular")
    @SecurityRequirements
    @Operation(summary = "인기 공연 조회", description = "최근 24시간 조회가 많은 공연을 돌려줍니다. 거래 가능한 매물이 있는 공연만 담습니다.")
    public PopularPerformanceResponse getPopular(
            @Parameter(description = "조회 개수, 기본 5·최대 20", example = "5")
            @RequestParam(required = false, defaultValue = "5") int limit,
            HttpServletRequest request) {
        requireOnly(request, POPULAR_QUERY_PARAMETERS);
        List<PopularPerformanceResponse.Item> items = viewService.popular(limit, Instant.now()).stream()
                .map(row -> new PopularPerformanceResponse.Item(row.performanceId(), row.title(), row.genre(),
                        row.venueName(), row.posterUrl(), row.viewCount(), row.listingCount(),
                        row.lowestUnitPrice()))
                .toList();
        return new PopularPerformanceResponse(items, PerformanceViewService.RANKING_WINDOW.toHours());
    }

    @GetMapping("/{performanceId}/listings")
    @Operation(summary = "공연별 매물 조회",
            description = "그 공연의 회차에 걸린 구매 가능 매물을 낮은가격순으로 조회합니다. 항목 형태는 매물 검색과 같습니다.")
    public SearchResponse.ListingPage getListings(
            @Parameter(description = "공연 식별자", required = true)
            @PathVariable Long performanceId,
            @Parameter(description = "그 공연의 회차 하나로 좁히기")
            @RequestParam(required = false) String sessionId,
            @Parameter(description = "이전 응답의 불투명 커서")
            @RequestParam(required = false) String cursor,
            @Parameter(description = "조회 개수, 기본 20·최대 100", example = "20")
            @RequestParam(required = false) String limit,
            HttpServletRequest request) {
        requireOnly(request, LISTING_QUERY_PARAMETERS);
        return performanceService.getListings(performanceId, sessionId, cursor, limit);
    }

    private void requireOnly(HttpServletRequest request, Set<String> allowed) {
        boolean hasUnknown = request.getParameterMap().keySet().stream()
                .anyMatch(parameter -> !allowed.contains(parameter));
        if (hasUnknown) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
    }
}
