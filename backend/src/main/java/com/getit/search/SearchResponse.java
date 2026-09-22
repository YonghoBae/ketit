package com.getit.search;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

public final class SearchResponse {
    private SearchResponse() {
    }

    public record Listing(long listingId, String type, long performanceId, String performanceTitle,
            String genre, long sessionId, OffsetDateTime sessionStartsAt, String venueName,
            String seatType, String seatGrade, Integer floor, String zone, String rowNo,
            int quantity, boolean sellerAttestedAdjacent, List<String> delivery,
            int unitPrice, int faceValue, boolean negotiable, String status, int version,
            OffsetDateTime createdAt) {
    }

    public record ClearedSelection(String filter, Object value, String reason) {
        public ClearedSelection(String filter, Object value) {
            this(filter, value, "OPTION_DISAPPEARED");
        }
    }

    public record Page(List<Listing> items, String nextCursor, boolean hasNext,
            List<ClearedSelection> clearedSelections) {

        /** 조회를 하지 않고 0건으로 답할 때 쓴다. §3 응답과 같은 모양을 유지한다. */
        static Page empty() {
            return new Page(List.of(), null, false, List.of());
        }
    }

    /**
     * PERF-BROWSE-002: 공연별 매물 목록의 봉투. {@link Page}와 달리 {@code clearedSelections}가
     * 없다 — 자동 해제할 필터 선택이 애초에 없다(SRCH-OPT-005는 필터 옵션 경로의 규칙이다).
     */
    public record ListingPage(List<Listing> items, String nextCursor, boolean hasNext) {
    }

    /**
     * PERF-BROWSE-001: 공연 카드가 싣는 매물 집계. {@code lowestNormalPrice}는 NORMAL 매물이
     * 없으면 null이며 0이나 정가로 대체하지 않는다. {@code lowestUnitPrice}는 더치 현재가를
     * 포함한 조회 시각의 최저 유효단가(SRCH-FLT-003과 같은 식)이고, 구매 가능 매물이 0건일
     * 때만 null이다. 공연 카드가 적는 가격은 이것이다.
     */
    public record ListingRollup(long availableCount, Integer lowestNormalPrice, long dutchCount,
            Integer lowestUnitPrice) {
        public static final ListingRollup EMPTY = new ListingRollup(0, null, 0, null);
    }

    public record Option(Object value, String label, long count) {
    }

    public record SeatGrade(String seatType, String value, String label, long count) {
    }

    public record FilterOptions(long totalCount, Map<String, List<?>> options,
            List<ClearedSelection> clearedSelections, SearchFilters appliedFilters) {
    }
}
