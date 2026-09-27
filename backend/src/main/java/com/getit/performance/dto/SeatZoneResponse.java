package com.getit.performance.dto;

import java.util.List;

/** 공연별로 관리자가 등록한 공식 구역 목록이다. */
public record SeatZoneResponse(Long performanceId, List<String> zones) {
}
