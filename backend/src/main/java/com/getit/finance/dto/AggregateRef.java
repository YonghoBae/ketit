package com.getit.finance.dto;

/**
 * 대사 응답이 함께 싣는 애그리게이트 한 줄. 정본은 docs/api/trade-api.md §5다.
 *
 * <p>관리자가 판정 직후의 상태를 다시 조회하지 않아도 되게 하는 값이며, {@code version}은
 * 다음 명령에 넣을 stale-read 가드다.
 */
public record AggregateRef(Long id, String status, Integer version) {
}
