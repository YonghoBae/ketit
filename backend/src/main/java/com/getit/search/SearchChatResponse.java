package com.getit.search;

import java.time.LocalDate;
import java.util.List;

/** search-api.md §5.7. {@code search}는 §3 응답과 같은 구조다. */
public record SearchChatResponse(Interpretation interpretation, List<Unsupported> unsupportedExpressions,
        List<Unresolved> unresolvedValues, Fallback fallback, SearchResponse.Page search) {

    public record Interpretation(List<Chip> chips, AppliedFilters filters) {
    }

    /** {@code filter}는 {@code GET /api/search/listings} 파라미터 이름과 1:1이다. */
    public record Chip(String filter, Object value, String label, String source) {
    }

    /** 실제로 검색에 적용된 조건 전체. 그대로 {@code GET /api/search/listings}에 실을 수 있다. */
    public record AppliedFilters(LocalDate dateFrom, LocalDate dateTo, String time, List<String> seatTypes,
            List<String> seatGrades, List<Integer> floors, List<String> zones, Integer maxFrontNumber,
            Integer quantity, boolean adjacentOnly, String keyword, List<String> deliveryMethods,
            List<String> genres, String sort) {

        static AppliedFilters of(SearchFilters f) {
            return new AppliedFilters(f.dateFrom(), f.dateTo(), f.time(), f.seatTypes(), f.seatGrades(), f.floors(),
                    f.zones(), f.maxFrontNumber(), f.quantity(), f.adjacentOnly(), f.keyword(), f.deliveryMethods(),
                    f.genres(), "PRICE_ASC");
        }
    }

    /** {@code reason}: NO_CRITERION | PRICE_CEILING | OUT_OF_SCOPE. */
    public record Unsupported(String expression, String reason) {
    }

    /** {@code reason}은 NOT_FOUND 하나다. */
    public record Unresolved(String filter, Object value, String reason) {
    }

    /** {@code reason}: MODEL_TIMEOUT | MODEL_API_ERROR | MODEL_SCHEMA_VIOLATION. */
    public record Fallback(String reason, String notice) {
    }
}
