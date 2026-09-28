package com.getit.dispute.dto;

import com.getit.common.time.Kst;
import com.getit.dispute.AdminDisputeQueueReader.QueueRow;
import com.getit.dispute.DisputeReason;
import com.getit.dispute.DisputeResolution;
import com.getit.dispute.DisputeStatus;
import java.time.OffsetDateTime;

/**
 * 관리자 심사 큐의 항목. 정본은 docs/api/order-api.md §4다.
 *
 * <p><b>관리자가 이 목록만 보고 판정할 수 있어야 한다.</b> 판정 명령이 {@code version}과
 * {@code orderVersion}을 함께 요구하므로 둘 다 싣고, 판단 근거인 주문 상태·금액·거래방식·
 * 공연 일시와 정산·환불 진행 상태도 함께 싣는다. 상세를 다시 읽어야 한다면 목록의 의미가 없다.
 * 어느 거래인지 알아보라고 공연명과 두 당사자의 닉네임도 싣는다 — 번호만으로는 알아볼 수 없다.
 *
 * <p>{@code evidenceCount}는 개수만이다. 파일 목록과 경로는 {@code GET /api/disputes/{disputeId}}에서
 * 읽는다.
 */
public record AdminDisputeItem(
        Long disputeId,
        Long orderId,
        DisputeReason reason,
        DisputeStatus status,
        DisputeResolution resolution,
        int version,
        String orderStatus,
        int orderVersion,
        Long buyerId,
        String buyerNickname,
        Long sellerId,
        String sellerNickname,
        int totalAmount,
        String deliveryMethod,
        String performanceTitle,
        OffsetDateTime sessionStartsAt,
        EvidenceCount evidenceCount,
        String settlementState,
        String refundState,
        OffsetDateTime createdAt) {

    public static AdminDisputeItem of(QueueRow row) {
        return new AdminDisputeItem(
                row.disputeId(),
                row.orderId(),
                row.reason(),
                row.status(),
                row.resolution(),
                row.version(),
                row.orderStatus(),
                row.orderVersion(),
                row.buyerId(),
                row.buyerNickname(),
                row.sellerId(),
                row.sellerNickname(),
                row.totalAmount(),
                row.deliveryMethod(),
                row.performanceTitle(),
                Kst.at(row.sessionStartsAt()),
                new EvidenceCount(row.imageCount(), row.videoCount()),
                row.settlementState(),
                row.refundState(),
                Kst.at(row.createdAt()));
    }

    /** 필드명은 {@code image}·{@code video}다. 정본이 단수형이므로 복수형으로 쓰지 않는다. */
    public record EvidenceCount(int image, int video) {
    }
}
