package com.getit.performance.dto;

import com.getit.performance.Performance;
import com.getit.search.SearchResponse.ListingRollup;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * 찜 목록 응답({@code PERF-WISH-002}). 계약의 정본은 performance-catalog-api.md의
 * {@code GET /api/performances/wishes}다.
 *
 * <p>{@code wished}가 없다. 찜 목록의 모든 항목은 찜한 것이라 그 필드가 항상 참이다.
 *
 * <p>{@code availableListingCount}가 0인 항목이 정상이다({@code PERF-WISH-003}) — 매물이
 * 없어져도 찜은 남는다. 인기 목록이 매물 없는 공연을 빼는 것과 의도가 반대다.
 *
 * <p>공통 커서 페이지 모양이다(trade-api.md §1.3) — {@code nextCursor}는 마지막 항목의
 * 정렬 키를 담은 불투명 문자열이고 {@code hasNext = false}이면 {@code null}이다.
 */
public record WishedPerformanceResponse(List<Item> items, String nextCursor, boolean hasNext) {

    public record Item(
            Long id,
            String title,
            String genre,
            String venueName,
            String posterUrl,
            LocalDate startsOn,
            LocalDate endsOn,
            long availableListingCount,
            Integer lowestNormalPrice,
            long dutchListingCount,
            Integer lowestUnitPrice,
            Instant wishedAt) {

        public static Item of(Performance performance, ListingRollup rollup, Instant wishedAt) {
            return new Item(
                    performance.getId(),
                    performance.getTitle(),
                    performance.getGenre(),
                    performance.getVenueName(),
                    performance.getPosterUrl(),
                    performance.getStartsOn(),
                    performance.getEndsOn(),
                    rollup.availableCount(),
                    rollup.lowestNormalPrice(),
                    rollup.dutchCount(),
                    rollup.lowestUnitPrice(),
                    wishedAt);
        }
    }
}
