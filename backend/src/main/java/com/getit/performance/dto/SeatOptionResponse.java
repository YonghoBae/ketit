package com.getit.performance.dto;

import java.util.List;

/**
 * {@code GET /api/performances/{performanceId}/seat-options} 응답.
 *
 * <p>자동구매 조건으로 걸 수 있는 층·구역 후보다({@code AP-REG-009}). 구매자는 여기 없는
 * 값을 조건으로 걸 수 없다 — 구역을 자유 입력으로 받으면 판매자 표기와 어긋나 영원히
 * 안 잡히는 조건이 만들어진다.
 *
 * <p>두 축은 서로 독립으로 센다. 검색 필터의 연쇄 집계({@code SRCH-OPT-004})를 따르지
 * 않는 이유는, 에이전트가 <b>아직 오지 않은</b> 매물을 기다리기 때문이다. 지금 매물의
 * 조합으로 선택지를 막으면 미래 매물을 미리 배제하게 된다.
 */
public record SeatOptionResponse(
        Long performanceId,
        List<FloorOption> floors,
        List<ZoneOption> zones) {

    public record FloorOption(int value, long count) {
    }

    public record ZoneOption(String value, long count) {
    }
}
