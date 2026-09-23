package com.getit.performance.dto;

import java.util.List;

/** 관리 화면은 목록 전체를 저장한다. 빈 배열은 그 공연의 구역 관리 해제다. */
public record ReplaceSeatZonesRequest(List<String> zones) {
}
