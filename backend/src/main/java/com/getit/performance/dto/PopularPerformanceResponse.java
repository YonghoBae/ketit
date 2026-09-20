package com.getit.performance.dto;

import java.util.List;

/**
 * 인기 목록 응답. 계약의 정본은 performance-catalog-api.md의
 * {@code GET /api/performances/popular}다.
 *
 * <p>{@code windowHours}를 응답에 담는 이유는 화면이 "최근 24시간"을 문구로 쓸 수 있게 하려는
 * 것이다. 창 길이가 바뀌면 문구도 같이 바뀌어야 하는데, 프론트에 숫자를 박아 두면 갈라진다.
 *
 * <p>순위 변동(`2계단 상승`)은 담지 않는다. 이전 순위를 저장해야 계산할 수 있고 그 저장을
 * 두지 않았다(`PERF-VIEW-002`).
 */
public record PopularPerformanceResponse(List<Item> items, long windowHours) {

    public record Item(long performanceId, String title, String genre, String venueName, String posterUrl,
            long viewCount, long listingCount, int lowestUnitPrice) {
    }
}
