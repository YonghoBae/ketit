package com.getit.performance.dto;

import java.util.List;

/**
 * 적재된 장르 목록({@code PERF-BROWSE-003}). 계약의 정본은 performance-catalog-api.md다.
 *
 * <p>{@code performanceCount}는 <b>공연 수</b>다. 검색의 장르 옵션은 매물 수를 세므로
 * ({@code SRCH-FLT-010}) 같은 장르에 대해 두 화면의 숫자가 다른 것이 정상이다 — 각 화면의
 * 목록 단위가 다르기 때문이며, 그래서 각자 자기 목록의 실제 길이와 맞는다.
 *
 * <p>값을 이 서버가 정하지 않는다. KOPIS가 준 문자열을 그대로 돌려주며, 허용 목록을 코드에
 * 두지 않는다 — 두면 적재된 값과 갈라진다.
 */
public record GenreListResponse(List<Item> items) {

    public record Item(String genre, long performanceCount) {
    }
}
