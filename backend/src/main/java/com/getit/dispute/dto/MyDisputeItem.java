package com.getit.dispute.dto;

import com.getit.common.time.Kst;
import com.getit.dispute.Dispute;
import com.getit.dispute.DisputeReason;
import com.getit.dispute.DisputeResolution;
import com.getit.dispute.DisputeStatus;
import java.time.OffsetDateTime;

/** 로그인한 구매자가 접수한 분쟁 목록 항목. */
public record MyDisputeItem(
        Long id,
        Long orderId,
        DisputeReason reason,
        DisputeStatus status,
        DisputeResolution resolution,
        OffsetDateTime createdAt) {

    public static MyDisputeItem of(Dispute dispute) {
        return new MyDisputeItem(
                dispute.getId(),
                dispute.getOrderId(),
                dispute.getReason(),
                dispute.getStatus(),
                dispute.getResolution(),
                Kst.at(dispute.getCreatedAt()));
    }
}
