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

    /**
     * {@code viewerCount}는 <b>조회 횟수가 아니라 조회한 회원 수</b>다({@code PERF-VIEW-002}). 한 회원이
     * 하루에 몇 번을 보든 1로 센다 — {@code PERF-VIEW-001}의 한 시간 창만으로는 한 사람이 24행까지
     * 만들 수 있어, 회원이 적을 때 한 사람의 행동이 순위를 뒤집었다.
     *
     * <p>{@code lowestNormalPrice}는 NORMAL 매물의 최저 단가다. NORMAL 매물이 없으면 {@code null}이고
     * 0이나 정가로 대체하지 않는다(`PERF-BROWSE-001`). {@code lowestUnitPrice}는 더치 매물의
     * 조회 시점 계산값을 포함하므로 공연 카드에 적지 않는다(`SRCH-FLT-003`) — 새로고침마다 값이
     * 바뀐다. 하위 호환을 위해 남겨 둔다.
     */
    public record Item(long performanceId, String title, String genre, String venueName, String posterUrl,
            String startsOn, String endsOn, long viewerCount, long listingCount, long dutchListingCount,
            Integer lowestNormalPrice, int lowestUnitPrice) {
    }
}
