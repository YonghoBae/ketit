package com.getit.search;

import java.time.LocalDate;
import java.util.List;

/** SRCH-FLT-001: 검색과 옵션 집계가 공유하는 열세 필터. */
public record SearchFilters(
        LocalDate dateFrom, LocalDate dateTo, String time,
        List<String> seatTypes, List<String> seatGrades, List<Integer> floors,
        List<String> zones, Integer maxFrontNumber, Integer quantity,
        boolean adjacentOnly, String keyword, List<String> deliveryMethods,
        List<String> genres, List<Long> performanceIds, Integer maxUnitPrice, Integer viewerAge) {

    public SearchFilters {
        seatTypes = List.copyOf(seatTypes);
        seatGrades = List.copyOf(seatGrades);
        floors = List.copyOf(floors);
        zones = List.copyOf(zones);
        deliveryMethods = List.copyOf(deliveryMethods);
        genres = List.copyOf(genres);
        performanceIds = List.copyOf(performanceIds);
    }

    public boolean standingOnly() {
        return seatTypes.equals(List.of("STANDING"));
    }

    /** 스탠딩만 고른 조회에서 층을 떼어낸 조건(§4.3). */
    SearchFilters withoutFloors() {
        return new SearchFilters(dateFrom, dateTo, time, seatTypes, seatGrades, List.of(), zones,
                maxFrontNumber, quantity, adjacentOnly, keyword, deliveryMethods, genres, performanceIds, maxUnitPrice, viewerAge);
    }
}
