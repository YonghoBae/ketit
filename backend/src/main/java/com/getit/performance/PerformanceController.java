package com.getit.performance;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.page.CursorPage;
import com.getit.performance.dto.GenreListResponse;
import com.getit.performance.dto.LastcallResponse;
import com.getit.performance.dto.PerformanceDetailResponse;
import com.getit.performance.dto.PerformanceSummaryResponse;
import com.getit.performance.dto.PopularPerformanceResponse;
import com.getit.performance.dto.SeatGradeResponse;
import com.getit.performance.dto.SeatOptionResponse;
import com.getit.performance.dto.SessionResponse;
import com.getit.performance.dto.ViewedPerformanceResponse;
import com.getit.performance.dto.WishedPerformanceResponse;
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
import java.time.LocalDate;
import java.time.ZoneId;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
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
    // PERF-BROWSE-002: 회차·좌석 등급은 공연에 종속된 축이라 여기서 좁힌다. 수량·연석·구역 같은
    // 검색 전용 필터는 여기 없다. 보내면 400이다.
    private static final Set<String> LISTING_QUERY_PARAMETERS =
            Set.of("sessionId", "seatGrade", "cursor", "limit");

    private static final Set<String> POPULAR_QUERY_PARAMETERS = Set.of("limit", "genre");
    private static final Set<String> GENRE_QUERY_PARAMETERS = Set.of("hasAvailableListings");
    private static final Set<String> SHELF_QUERY_PARAMETERS = Set.of("cursor", "limit");
    private static final Set<String> LASTCALL_QUERY_PARAMETERS = Set.of("from", "to", "cursor", "limit");
    private static final Set<String> LASTCALL_CALENDAR_QUERY_PARAMETERS = Set.of("from", "to");

    /** 공연 기간의 "끝났다" 판정 기준 시간대(`PERF-WISH-003`). 회차 검증과 같은 기준이다. */
    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

    private final PerformanceService performanceService;
    private final PerformanceViewService viewService;
    private final PerformanceShelfService shelfService;
    private final CurrentUserProvider currentUser;
    private final PerformanceLastcallService lastcallService;

    public PerformanceController(PerformanceService performanceService, PerformanceViewService viewService,
            PerformanceShelfService shelfService, CurrentUserProvider currentUser,
            PerformanceLastcallService lastcallService) {
        this.performanceService = performanceService;
        this.viewService = viewService;
        this.shelfService = shelfService;
        this.currentUser = currentUser;
        this.lastcallService = lastcallService;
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

    @GetMapping("/genres")
    @SecurityRequirements
    @Operation(summary = "적재된 장르 목록", description = "목록 화면이 장르를 하드코딩하지 않게 적재된 장르와 공연 수를 돌려줍니다.")
    public GenreListResponse getGenres(
            @Parameter(description = "true이면 거래 가능한 매물이 있는 공연만 센다", example = "true")
            @RequestParam(required = false) String hasAvailableListings,
            HttpServletRequest request) {
        requireOnly(request, GENRE_QUERY_PARAMETERS);
        return performanceService.getGenres(hasAvailableListings);
    }

    @GetMapping("/popular/genres")
    @SecurityRequirements
    @Operation(summary = "인기 순위 장르 목록",
            description = "인기 순위에 오른 공연이 있는 장르와 그 공연 수를 돌려줍니다. 순위와 같은 창·같은 자격 조건입니다.")
    public GenreListResponse getPopularGenres(HttpServletRequest request) {
        requireOnly(request, Set.of());
        List<GenreListResponse.Item> items = viewService.popularGenres(Instant.now()).stream()
                .map(row -> new GenreListResponse.Item(row.genre(), row.performanceCount()))
                .toList();
        return new GenreListResponse(items);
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

    @GetMapping("/{performanceId}/seat-options")
    @Operation(summary = "자동구매 층·구역 후보 조회")
    public SeatOptionResponse getSeatOptions(
            @Parameter(description = "공연 식별자", required = true)
            @PathVariable Long performanceId,
            HttpServletRequest request) {
        requireOnly(request, Set.of());
        return performanceService.getSeatOptions(performanceId);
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
            @Parameter(description = "장르. 생략하면 전체", example = "뮤지컬")
            @RequestParam(required = false) String genre,
            HttpServletRequest request) {
        requireOnly(request, POPULAR_QUERY_PARAMETERS);
        List<PopularPerformanceResponse.Item> items = viewService.popular(limit, genre, Instant.now()).stream()
                .map(row -> new PopularPerformanceResponse.Item(row.performanceId(), row.title(), row.genre(),
                        row.venueName(), row.posterUrl(), row.startsOn().toString(), row.endsOn().toString(),
                        row.viewerCount(), row.listingCount(), row.dutchListingCount(), row.lowestNormalPrice(),
                        row.lowestUnitPrice()))
                .toList();
        return new PopularPerformanceResponse(items, PerformanceViewService.RANKING_WINDOW.toHours());
    }

    /**
     * 임박 공연 목록({@code PERF-LAST-001}). 가격으로 정렬하지 않는다 — 예전에 이 화면이
     * 매물 검색을 빌려 써서 "제일 싼 100건"을 보여줬다.
     */
    @GetMapping("/lastcall")
    @SecurityRequirements
    @Operation(summary = "임박 공연 조회", description = "공연일이 가까운 회차를 이른 것부터 돌려줍니다. 구매 가능한 매물이 있는 회차만 담습니다.")
    public CursorPage<LastcallResponse.Item> getLastcall(
            @Parameter(description = "조회 시작 날짜(Asia/Seoul)", required = true, example = "2026-10-01")
            @RequestParam(required = false) String from,
            @Parameter(description = "조회 끝 날짜. 생략하면 상한 없음", example = "2026-10-31")
            @RequestParam(required = false) String to,
            @Parameter(description = "이전 응답의 불투명 커서")
            @RequestParam(required = false) String cursor,
            @Parameter(description = "조회 개수, 기본 20·최대 100", example = "20")
            @RequestParam(required = false) String limit,
            HttpServletRequest request) {
        requireOnly(request, LASTCALL_QUERY_PARAMETERS);
        return lastcallService.list(from, to, cursor, limit);
    }

    /** 달력 칸 밀도({@code PERF-LAST-007}). 최대 92행이라 페이지를 나누지 않는다. */
    @GetMapping("/lastcall/calendar")
    @SecurityRequirements
    @Operation(summary = "임박 공연 달력 밀도 조회", description = "날짜별 회차 수를 돌려줍니다. 회차가 없는 날짜는 생략합니다.")
    public LastcallResponse.Calendar getLastcallCalendar(
            @Parameter(description = "조회 시작 날짜(Asia/Seoul)", required = true, example = "2026-10-01")
            @RequestParam(required = false) String from,
            @Parameter(description = "조회 끝 날짜(Asia/Seoul). 최대 92일", required = true, example = "2026-10-31")
            @RequestParam(required = false) String to,
            HttpServletRequest request) {
        requireOnly(request, LASTCALL_CALENDAR_QUERY_PARAMETERS);
        return lastcallService.calendar(from, to);
    }

    /**
     * 최근 본 공연({@code PERF-VIEW-004}). 본인 것만 본다 — 회원은 토큰에서 오고 쿼리로
     * 다른 회원을 지목할 수 없다.
     */
    @GetMapping("/viewed")
    @Operation(summary = "최근 본 공연 조회", description = "본인이 최근에 본 공연을 최근 순으로 돌려줍니다. 한 공연은 한 줄입니다.")
    public ViewedPerformanceResponse getViewed(
            @Parameter(description = "이전 응답의 nextCursor. 생략하면 첫 페이지")
            @RequestParam(required = false) String cursor,
            @Parameter(description = "조회 개수, 기본 20·최대 50", example = "20")
            @RequestParam(required = false) Integer limit,
            HttpServletRequest request) {
        requireOnly(request, SHELF_QUERY_PARAMETERS);
        return shelfService.recentlyViewed(currentUser.requireUserId(), cursor, limit);
    }

    /**
     * 최근 본 목록에서 한 공연을 지운다({@code PERF-VIEW-008}). 조회 기록은 지우지 않는다 —
     * 인기 순위의 근거다({@code PERF-VIEW-002}).
     */
    @DeleteMapping("/viewed/{performanceId}")
    @Operation(summary = "최근 본 공연 하나 지우기", description = "최근 본 목록에서 그 공연을 뺍니다. 조회 기록과 인기 순위는 바뀌지 않고, 다시 보면 목록에 다시 나옵니다. 본 적이 없어도 성공입니다.")
    public ResponseEntity<Void> hideViewed(
            @Parameter(description = "공연 식별자", required = true)
            @PathVariable Long performanceId) {
        shelfService.hideViewed(currentUser.requireUserId(), performanceId, Instant.now());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/viewed")
    @Operation(summary = "최근 본 공연 전체 지우기", description = "최근 본 목록을 비웁니다. 조회 기록과 인기 순위는 바뀌지 않고, 지운 공연도 다시 보면 목록에 다시 나옵니다.")
    public ResponseEntity<Void> hideAllViewed(HttpServletRequest request) {
        requireOnly(request, Set.of());
        shelfService.hideAllViewed(currentUser.requireUserId(), Instant.now());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{performanceId}/wish")
    @Operation(summary = "공연 찜", description = "그 공연을 찜합니다. 이미 찜한 상태여도 성공이며 행은 늘지 않습니다.")
    public ResponseEntity<Void> wish(
            @Parameter(description = "공연 식별자", required = true)
            @PathVariable Long performanceId) {
        shelfService.wish(currentUser.requireUserId(), performanceId, Instant.now());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{performanceId}/wish")
    @Operation(summary = "공연 찜 해제", description = "찜을 해제합니다. 애초에 찜하지 않았어도 성공입니다.")
    public ResponseEntity<Void> unwish(
            @Parameter(description = "공연 식별자", required = true)
            @PathVariable Long performanceId) {
        shelfService.unwish(currentUser.requireUserId(), performanceId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/wished-ids")
    @Operation(summary = "내가 찜한 공연 식별자", description = "목록 화면이 카드마다 묻지 않고 하트를 겹쳐 그릴 수 있게 식별자만 돌려줍니다.")
    public WishedIdsResponse getWishedIds(HttpServletRequest request) {
        requireOnly(request, Set.of());
        return new WishedIdsResponse(shelfService.wishedIds(currentUser.requireUserId()));
    }

    /** 찜한 공연 식별자 목록. 배열을 그대로 돌려주면 필드를 더할 자리가 없다. */
    public record WishedIdsResponse(List<Long> performanceIds) {
    }

    @GetMapping("/{performanceId}/wish")
    @Operation(summary = "공연 찜 여부", description = "그 공연을 찜했는지 돌려줍니다. 공연 상세는 공개 읽기라 회원별로 갈리는 값을 담지 않습니다.")
    public WishStateResponse getWishState(
            @Parameter(description = "공연 식별자", required = true)
            @PathVariable Long performanceId) {
        return new WishStateResponse(shelfService.isWished(currentUser.requireUserId(), performanceId));
    }

    /** 찜 여부 한 줄. 불리언 하나를 그대로 돌려주면 필드를 더할 자리가 없다. */
    public record WishStateResponse(boolean wished) {
    }

    @GetMapping("/wishes")
    @Operation(summary = "찜한 공연 조회", description = "찜한 공연을 최근 찜한 순으로 돌려줍니다. 공연 기간이 끝난 공연은 담지 않습니다.")
    public WishedPerformanceResponse getWishes(
            @Parameter(description = "이전 응답의 nextCursor. 생략하면 첫 페이지")
            @RequestParam(required = false) String cursor,
            @Parameter(description = "조회 개수, 기본 20·최대 50", example = "20")
            @RequestParam(required = false) Integer limit,
            HttpServletRequest request) {
        requireOnly(request, SHELF_QUERY_PARAMETERS);
        return shelfService.wished(currentUser.requireUserId(), cursor, limit, LocalDate.now(SEOUL));
    }

    @GetMapping("/{performanceId}/listings")
    @Operation(summary = "공연별 매물 조회",
            description = "그 공연의 회차에 걸린 구매 가능 매물을 낮은가격순으로 조회합니다. 항목 형태는 매물 검색과 같습니다.")
    public SearchResponse.ListingPage getListings(
            @Parameter(description = "공연 식별자", required = true)
            @PathVariable Long performanceId,
            @Parameter(description = "그 공연의 회차 하나로 좁히기")
            @RequestParam(required = false) String sessionId,
            @Parameter(description = "좌석 등급 하나로 좁히기(정확 일치, 30자 이하)")
            @RequestParam(required = false) String seatGrade,
            @Parameter(description = "이전 응답의 불투명 커서")
            @RequestParam(required = false) String cursor,
            @Parameter(description = "조회 개수, 기본 20·최대 100", example = "20")
            @RequestParam(required = false) String limit,
            HttpServletRequest request) {
        requireOnly(request, LISTING_QUERY_PARAMETERS);
        return performanceService.getListings(performanceId, sessionId, seatGrade, cursor, limit);
    }

    private void requireOnly(HttpServletRequest request, Set<String> allowed) {
        boolean hasUnknown = request.getParameterMap().keySet().stream()
                .anyMatch(parameter -> !allowed.contains(parameter));
        if (hasUnknown) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
    }
}
