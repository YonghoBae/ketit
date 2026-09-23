package com.getit.order.dto;

import com.getit.order.OrderListReader;
import com.getit.order.OrderStatus;
import com.getit.common.time.Kst;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 구매자 주문 목록의 항목. 정본은 docs/api/order-api.md §3이다.
 *
 * <p>{@code GET /api/orders/{orderId}}의 <b>부분집합</b>이며 새 필드를 만들지 않는다. 목록에만
 * 있는 필드가 생기면 화면이 목록과 상세에서 다른 것을 보여주기 시작한다.
 *
 * <p>{@code settlement}는 여기 없다. 구매자가 판매자의 정산 진행 상황을 알 이유가 없다.
 *
 * @param disputableUntil {@code autoConfirmAt}과 <b>같은 시각의 다른 이름</b>이다. 분쟁 접수
 *                        기한이며, 확정된 주문에서도 이 시각까지는 분쟁을 열 수 있다는 것을
 *                        화면이 보여주기 위해 따로 싣는다({@code ESCROW-STATE-006})
 */
public record BuyerOrderItem(
        Long id,
        OrderStatus status,
        int version,
        Long sellerId,
        ListingSummary listing,
        int unitPrice,
        int quantity,
        int shippingFee,
        int totalAmount,
        String deliveryMethod,
        Long agentId,
        String paymentState,
        String refundState,
        String disputeStatus,
        OffsetDateTime autoConfirmAt,
        OffsetDateTime disputableUntil,
        List<String> allowedActions,
        OffsetDateTime createdAt) {

    /** 자동확정·분쟁 기한 모두 공연 회차 시작 +24시간이다({@code AP-ORDER-003}). */
    private static final Duration AFTER_SESSION_START = Duration.ofHours(24);

    public static BuyerOrderItem of(OrderListReader.OrderListRow row, java.time.Instant now) {
        OffsetDateTime deadline = Kst.at(row.sessionStartsAt().plus(AFTER_SESSION_START));

        return new BuyerOrderItem(
                row.id(),
                row.status(),
                row.version(),
                row.sellerId(),
                new ListingSummary(
                        row.listingId(),
                        row.performanceId(),
                        row.performanceTitle(),
                        row.posterUrl(),
                        row.venueName(),
                        row.sessionId(),
                        Kst.at(row.sessionStartsAt()),
                        row.seatType(),
                        row.seatGrade()),
                row.price(),
                row.quantity(),
                row.shippingFee(),
                row.totalAmount(),
                row.deliveryMethod(),
                row.agentId(),
                ExposedState.ofPayment(row.paymentStatus()),
                row.refundStatus() == null ? null : ExposedState.of(row.refundStatus()),
                row.disputeStatus(),
                deadline,
                deadline,
                allowedActionsFor(row, now),
                Kst.at(row.createdAt()));
    }

    /**
     * 구매자 역할로 필터한 허용 다음 행동(§1.13).
     *
     * <p>세 가지가 중요하다.
     * <ul>
     *   <li><b>{@code CANCEL}이 어떤 상태에서도 없다.</b> 구매자 변심 취소는 기능 자체가
     *       존재하지 않는다({@code ESCROW-STATE-004}).</li>
     *   <li>{@code CONFIRMED}에서도 기한 전이고 정산 이체가 아직 나가지 않았으면
     *       {@code OPEN_DISPUTE}가 남는다({@code ESCROW-STATE-006}). 확정을 눌렀다고 분쟁권이
     *       바로 사라지지 않는다.</li>
     *   <li>{@code REFUND_PENDING}은 종결이 아니지만 사용자가 할 수 있는 일이 없어 빈 목록이다
     *       ({@code ESCROW-FLOW-002}).</li>
     * </ul>
     */
    private static List<String> allowedActionsFor(
            OrderListReader.OrderListRow row, java.time.Instant now) {

        boolean beforeDeadline = now.isBefore(row.sessionStartsAt().plus(AFTER_SESSION_START));
        boolean disputeOpen = "OPEN".equals(row.disputeStatus());

        if (row.status() == OrderStatus.PAID) {
            return disputeOpen ? List.of() : List.of("MARK_TICKET_RECEIVED", "OPEN_DISPUTE");
        }
        if (row.status() == OrderStatus.TICKET_SENT) {
            return disputeOpen ? List.of() : List.of("CONFIRM", "OPEN_DISPUTE");
        }
        if (row.status() == OrderStatus.CONFIRMED
                && beforeDeadline && !row.settlementTransferStarted() && !disputeOpen) {
            return List.of("OPEN_DISPUTE");
        }
        return List.of();
    }

    public record ListingSummary(
            Long id,
            Long performanceId,
            String performanceTitle,
            String posterUrl,
            String venueName,
            Long sessionId,
            OffsetDateTime sessionStartsAt,
            String seatType,
            String seatGrade) {
    }
}
