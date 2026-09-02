package com.getit.dispute.dto;

import com.getit.common.time.Kst;
import com.getit.dispute.Dispute;
import com.getit.dispute.DisputeEvidence;
import com.getit.dispute.DisputeReason;
import com.getit.dispute.DisputeResolution;
import com.getit.dispute.DisputeStatus;
import com.getit.order.Order;
import java.time.OffsetDateTime;
import java.util.List;

/** 분쟁 접수의 201 응답. 정본은 docs/api/trade-api.md §4다. */
public record DisputeResponse(
        Long id,
        Long orderId,
        DisputeReason reason,
        DisputeStatus status,
        DisputeResolution resolution,
        int version,
        List<EvidenceItem> evidence,
        OrderSummary order,
        OffsetDateTime createdAt) {

    public static DisputeResponse of(Dispute dispute, Order order, List<DisputeEvidence> evidence) {
        return new DisputeResponse(
                dispute.getId(),
                dispute.getOrderId(),
                dispute.getReason(),
                dispute.getStatus(),
                dispute.getResolution(),
                dispute.getVersion(),
                evidence.stream().map(EvidenceItem::of).toList(),
                new OrderSummary(order.getId(), order.getStatus().name(), order.getVersion()),
                Kst.at(dispute.getCreatedAt()));
    }

    public record OrderSummary(Long id, String status, int version) {
    }
}
