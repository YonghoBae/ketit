package com.getit.finance.dto;

/**
 * 환불 대사 결과. 정본은 docs/api/trade-api.md §5
 * {@code POST /api/admin/refunds/{refundId}/reconcile}다.
 *
 * <p>{@code payment.state}가 {@code OFFSET_BY_REFUND}인 것은 <b>환불로 결제가 상쇄됐다</b>는
 * 뜻이며 카드 거래 취소 자체가 아니다.
 *
 * <p>{@code order}와 {@code listing}은 사유에 따라 하나만 채워진다. 승인 보상 환불
 * ({@code APPROVAL_COMPENSATION})은 주문이 없어 매물이 소유 애그리게이트다.
 */
public record RefundReconcileResponse(
        Long refundId,
        String state,
        String cause,
        int amount,
        PaymentRef payment,
        AggregateRef order,
        AggregateRef listing,
        String completedAt) {
}
