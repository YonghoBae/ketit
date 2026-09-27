package com.getit.performance.dto;

import com.getit.performance.Performance;
import com.getit.search.SearchResponse.ListingRollup;
import java.time.LocalDate;

/**
 * {@code GET /api/performances} 목록 항목.
 *
 * <p>뒤의 집계 세 필드는 이 목록 전용이며 상세 응답에는 없다(PERF-BROWSE-001).
 * {@code lowestNormalPrice}는 NORMAL 매물이 없으면 null이다 — 0이나 정가로 대체하지 않는다.
 * 그래서 {@code availableListingCount}가 1 이상인데 최저가가 null인 조합은 정상이고,
 * 그 공연에 DUTCH 매물만 있다는 뜻이다. {@code lowestUnitPrice}는 더치 현재가를 포함한 조회
 * 시각의 최저가이고 카드가 적는 값이다 — 매물이 0건일 때만 null이다.
 */
public record PerformanceSummaryResponse(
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
        Integer lowestUnitPrice) {

    public static PerformanceSummaryResponse of(Performance performance, ListingRollup rollup) {
        return new PerformanceSummaryResponse(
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
                rollup.lowestUnitPrice());
    }
}
