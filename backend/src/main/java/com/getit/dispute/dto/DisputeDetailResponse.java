package com.getit.dispute.dto;

import com.getit.common.time.Kst;
import com.getit.dispute.Dispute;
import com.getit.dispute.DisputeEvidence;
import com.getit.dispute.DisputeReason;
import com.getit.dispute.DisputeResolution;
import com.getit.dispute.DisputeStatus;
import com.getit.order.Order;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 분쟁 상세. 정본은 docs/api/order-api.md §4다.
 *
 * <p>구매자·판매자·{@code ADMIN}이 같은 경로를 쓰고 <b>노출 필드만 다르다</b>.
 * {@code resolvedBy}와 {@code orderVersion}은 {@code ADMIN}에게만 나간다 — 판정한 관리자가
 * 누구인지는 당사자가 알 이유가 없고, {@code orderVersion}은 판정 명령의 stale-read 가드라
 * 관리자 콘솔에만 필요하다.
 *
 * <p>판정 메모는 처리 관리자 식별자와 마찬가지로 관리자에게만 노출한다.
 */
public record DisputeDetailResponse(
        Long id,
        Long orderId,
        DisputeReason reason,
        String description,
        DisputeStatus status,
        DisputeResolution resolution,
        String resolutionNote,
        int version,
        Long resolvedBy,
        Integer orderVersion,
        OffsetDateTime resolvedAt,
        OffsetDateTime createdAt,
        OrderSummary order,
        List<EvidenceItem> evidence) {

    public static DisputeDetailResponse of(
            Dispute dispute,
            Order order,
            Instant sessionStartsAt,
            List<DisputeEvidence> evidence,
            boolean forAdmin) {

        return new DisputeDetailResponse(
                dispute.getId(),
                dispute.getOrderId(),
                dispute.getReason(),
                dispute.getDescription(),
                dispute.getStatus(),
                dispute.getResolution(),
                forAdmin ? dispute.getResolutionNote() : null,
                dispute.getVersion(),
                forAdmin ? dispute.getResolvedBy() : null,
                forAdmin ? order.getVersion() : null,
                Kst.at(dispute.getResolvedAt()),
                Kst.at(dispute.getCreatedAt()),
                new OrderSummary(
                        order.getId(),
                        order.getStatus().name(),
                        order.getVersion(),
                        order.getTotalAmount(),
                        Kst.at(sessionStartsAt)),
                evidence.stream().map(EvidenceItem::of).toList());
    }

    public record OrderSummary(
            Long id, String status, int version, int totalAmount, OffsetDateTime sessionStartsAt) {
    }
}
