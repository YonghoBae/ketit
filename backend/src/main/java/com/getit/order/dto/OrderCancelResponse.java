package com.getit.order.dto;

import com.getit.order.Order;
import com.getit.order.OrderStatus;
import com.getit.refund.CancellationPenalty;
import com.getit.refund.Refund;

/**
 * 판매자 취소의 응답. 정본은 docs/api/trade-api.md §4다.
 *
 * <p>{@code refund}와 {@code penalty}가 <b>독립</b>이라는 것이 이 표현의 요점이다. 페널티
 * 청구가 실패해도 HTTP 상태는 바뀌지 않고 {@code penalty.status}로만 드러난다
 * ({@code ESCROW-PT-001}). 환불은 그것과 무관하게 진행된다.
 */
public record OrderCancelResponse(
        Long id,
        OrderStatus status,
        int version,
        RefundSummary refund,
        PenaltySummary penalty) {

    public static OrderCancelResponse of(Order order, Refund refund, CancellationPenalty penalty) {
        return new OrderCancelResponse(
                order.getId(),
                order.getStatus(),
                order.getVersion(),
                new RefundSummary(
                        refund.getId(),
                        ExposedState.of(refund.getStatus().name()),
                        refund.getCause().name(),
                        refund.getAmount()),
                penalty == null ? null : new PenaltySummary(
                        penalty.getId(),
                        ExposedState.of(penalty.getStatus().name()),
                        penalty.getAmount()));
    }

    public record RefundSummary(Long id, String state, String cause, int amount) {
    }

    public record PenaltySummary(Long id, String status, int amount) {
    }
}
