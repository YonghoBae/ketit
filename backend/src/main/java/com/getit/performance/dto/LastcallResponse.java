package com.getit.performance.dto;

import java.util.List;

/**
 * 임박 공연 응답({@code PERF-LAST-001~007}).
 *
 * <p>{@code lowestUnitPrice}는 더치 현재가를 포함한 조회 시각의 최저가다({@code PERF-LAST-006}).
 * 새로고침마다 바뀔 수 있다는 것을 알고 싣는다 — 카드가 {@code 가격 변동 중}이라고만 적으면
 * 지금 얼마에 살 수 있는지를 답하지 못했다. D-day 문자열은 없다. 23:30 공연과 00:30 공연이 오늘과 내일로 갈리는 규칙은 표시 규칙이라
 * 클라이언트가 갖는다.
 */
public final class LastcallResponse {

    /**
     * @param sessionStartsAt  KST 오프셋을 붙인 ISO-8601 문자열
     * @param listingCount     그 <b>회차</b>의 구매 가능 매물 수. 공연 전체가 아니다
     * @param lowestNormalPrice {@code NORMAL} 매물이 없으면 {@code null}. 0이나 정가로
     *                          대체하지 않는다({@code PERF-BROWSE-001})
     * @param lowestUnitPrice   조회 시각의 최저 유효단가. 목록 행은 매물이 1건 이상이라 사실상 늘 있다 — 두 쿼리 사이에 마지막 매물이 팔린 경우만 null
     * @param maxDiscountRate   그 회차 매물 중 정가 대비 가장 큰 할인율(정수 %, 버림)
     * @param viewerCount       최근 24시간에 그 <b>공연</b>을 조회한 회원 수. 인기 순위와 같은 값이다
     */
    public record Item(long performanceId, long sessionId, String sessionStartsAt, String title,
            String genre, String venueName, String posterUrl,
            long listingCount, long dutchListingCount, Integer lowestNormalPrice,
            Integer lowestUnitPrice, int maxDiscountRate, long viewerCount) {
    }

    /** 달력 밀도. Task 4가 채운다. */
    public record Day(String date, long performanceCount) {
    }

    public record Calendar(List<Day> days) {
    }

    private LastcallResponse() {
    }
}
