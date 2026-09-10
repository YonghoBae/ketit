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
    }

    public record Option(Object value, String label, long count) {
    }

    public record SeatGrade(String seatType, String value, String label, long count) {
    }

    public record FilterOptions(long totalCount, Map<String, List<?>> options,
            List<ClearedSelection> clearedSelections, SearchFilters appliedFilters) {
    }
}
