package com.getit.order.dto;

/**
 * 판매자 취소 요청. 정본은 docs/api/trade-api.md §4다.
 *
 * @param reason 1–500자 필수. 구매자 알림 본문에 그대로 인용하므로 빈 문자열을 받지 않는다
 */
public record CancelOrderRequest(Integer version, String reason) {
}
