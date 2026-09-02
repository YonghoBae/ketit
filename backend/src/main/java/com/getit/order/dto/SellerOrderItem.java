package com.getit.order.dto;

import com.getit.common.time.Kst;
import com.getit.order.OrderListReader;
import com.getit.order.OrderStatus;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 판매자 주문 목록의 항목. 정본은 docs/api/order-api.md §3이다.
 *
 * <p>구매자 항목과 다른 점은 셋이다 — {@code buyerId}가 보이고, {@code settlementState}가
 * 보이며, {@code refundState}가 <b>없다</b>. 환불 진행 상황은 구매자의 것이다.
 *
 * <p>{@code totalAmount}가 곧 정산 예정액이다. 플랫폼 수수료가 0원이라 별도 정산액 필드를
 * 두지 않는다({@code ESCROW-AMT-003}·{@code ESCROW-AMT-004}) — 두면 두 값이 갈라질 자리가 생긴다.
 */
public record SellerOrderItem(
        Long id,
        OrderStatus status,
        int version,
        Long buyerId,
        ListingSummary listing,
        int unitPrice,
        int quantity,
        int shippingFee,
        int totalAmount,
        String deliveryMethod,
        String settlementState,
        String disputeStatus,
        OffsetDateTime autoConfirmAt,
        List<String> allowedActions,
        OffsetDateTime createdAt) {

    private static final Duration AFTER_SESSION_START = Duration.ofHours(24);

    public static SellerOrderItem of(OrderListReader.OrderListRow row) {
        return new SellerOrderItem(
                row.id(),
                row.status(),
                row.version(),
                row.buyerId(),
                new ListingSummary(
                        row.listingId(),
                        row.performanceId(),
                        row.performanceTitle(),
                        row.sessionId(),
                        Kst.at(row.sessionStartsAt()),
                        row.seatType(),
                        row.seatGrade(),
                        row.listingStatus()),
                row.price(),
                row.quantity(),
                row.shippingFee(),
                row.totalAmount(),
                row.deliveryMethod(),
                // REQUESTED는 "정산 행이 생겼다"이지 "입금됐다"가 아니다(ESCROW-STATE-009).
                row.settlementStatus() == null ? null : ExposedState.of(row.settlementStatus()),
                row.disputeStatus(),
                Kst.at(row.sessionStartsAt().plus(AFTER_SESSION_START)),
                allowedActionsFor(row.status()),
                Kst.at(row.createdAt()));
    }

    /**
     * 판매자 역할로 필터한 허용 다음 행동.
     *
     * <p>{@code PAID}에서만 둘이고 나머지는 전부 빈 목록이다. 판매자에게는 구매확정도 분쟁
     * 접수도 경로가 없다 — 그 둘은 구매자의 보호 장치이므로 상대가 쓸 수 있으면 의미가 없다.
     */
    private static List<String> allowedActionsFor(OrderStatus status) {
        return status == OrderStatus.PAID ? List.of("MARK_TICKET_SENT", "CANCEL") : List.of();
    }

    public record ListingSummary(
            Long id,
            Long performanceId,
            String performanceTitle,
            Long sessionId,
            OffsetDateTime sessionStartsAt,
            String seatType,
            String seatGrade,
            String status) {
    }
}
