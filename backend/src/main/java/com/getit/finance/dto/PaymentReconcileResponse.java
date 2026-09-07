package com.getit.finance.dto;

/**
 * 결제 대사 결과. 정본은 docs/api/trade-api.md §5
 * {@code POST /api/admin/payments/{paymentId}/reconcile}다.
 *
 * <p>{@code state}는 §1.13의 사용자 노출 상태다. 성공 판정은 {@code PAID}와 주문 식별자를,
 * 실패 판정은 {@code FAILED}와 {@code orderId: null}을 낸다.
 *
 * <p>{@code agent}는 자동구매 결제에만 있다. 수동구매·가격제안 결제는 에이전트가 없어
 * {@code null}이다. 제공자 식별자는 어떤 필드에도 없다(§1.8).
 */
public record PaymentReconcileResponse(
        Long paymentId,
        String state,
        Long orderId,
        AggregateRef listing,
        AggregateRef agent) {
}
