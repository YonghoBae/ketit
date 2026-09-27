package com.getit.performance.dto;

import com.getit.performance.Performance;
import com.getit.search.SearchResponse.ListingRollup;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * 최근 본 공연 응답({@code PERF-VIEW-004}). 계약의 정본은 performance-catalog-api.md의
 * {@code GET /api/performances/viewed}다.
 *
 * <p>집계 세 필드는 공연 목록({@link PerformanceSummaryResponse})과 <b>이름까지 같다.</b>
 * 화면이 같은 카드 컴포넌트를 쓰기 때문이며, 값도 같은 판정에서 나온다({@code PERF-BROWSE-001}).
 *
 * <p>{@code wished}를 함께 싣는 이유는 목록에서 바로 하트를 그리려면 찜 여부가 필요한데,
 * 항목마다 따로 물으면 스무 번 호출이 된다.
 *
 * <p>공통 커서 페이지 모양이다(trade-api.md §1.3) — {@code nextCursor}는 마지막 항목의
 * 정렬 키를 담은 불투명 문자열이고 {@code hasNext = false}이면 {@code null}이다.
 */
public record ViewedPerformanceResponse(List<Item> items, String nextCursor, boolean hasNext) {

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
            Instant viewedAt,
            boolean wished) {

        public static Item of(Performance performance, ListingRollup rollup, Instant viewedAt, boolean wished) {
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
                    viewedAt,
                    wished);
        }
    }
}
