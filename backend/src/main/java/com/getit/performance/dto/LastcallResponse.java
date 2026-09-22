package com.getit.performance.dto;

import java.util.List;

/**
 * 임박 공연 응답({@code PERF-LAST-001~007}).
 *
 * <p>{@code lowestUnitPrice}(더치 현재가)를 담는 필드가 없는 것은 실수가 아니라 계약이다
 * ({@code PERF-LAST-006}) — 조회 시각의 함수라 목록에 실으면 새로고침마다 값이 바뀐다.
 * D-day 문자열도 없다. 23:30 공연과 00:30 공연이 오늘과 내일로 갈리는 규칙은 표시 규칙이라
 * 클라이언트가 갖는다.
 */
public final class LastcallResponse {

    /**
     * @param sessionStartsAt  KST 오프셋을 붙인 ISO-8601 문자열
     * @param listingCount     그 <b>회차</b>의 구매 가능 매물 수. 공연 전체가 아니다
     * @param lowestNormalPrice {@code NORMAL} 매물이 없으면 {@code null}. 0이나 정가로
     *                          대체하지 않는다({@code PERF-BROWSE-001})
     */
    public record Item(long performanceId, long sessionId, String sessionStartsAt, String title,
            String genre, String venueName, String posterUrl,
            long listingCount, long dutchListingCount, Integer lowestNormalPrice) {
    }

    /** 달력 밀도. Task 4가 채운다. */
    public record Day(String date, long performanceCount) {
    }

    public record Calendar(List<Day> days) {
    }

    private LastcallResponse() {
    }
}
