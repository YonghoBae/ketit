package com.getit.order.dto;

/**
 * 상태를 바꾸는 명령의 최소 본문. 정본은 docs/api/trade-api.md §1.4다.
 *
 * <p>{@code version}이 없으면 400 {@code VERSION_REQUIRED}다 — 422가 아니다. 스키마상 필수인
 * 필드의 누락이지 값이 잘못된 것이 아니기 때문이다(§1.12).
 */
public record VersionRequest(Integer version) {
}
