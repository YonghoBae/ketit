package com.getit.finance.dto;

/**
 * 환불 대사 응답이 싣는 원 결제 한 줄. 정본은 docs/api/trade-api.md §5다.
 *
 * <p><b>{@link AggregateRef}와 필드 이름이 다르다</b> — 여기는 {@code status}가 아니라
 * {@code state}(§1.13의 사용자 노출 상태)이고 {@code version}이 없다. 결제에는 낙관적 잠금이
 * 없기 때문이다. 명세의 철자를 그대로 따른다.
 */
public record PaymentRef(Long id, String state) {
}
