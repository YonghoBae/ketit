package com.getit.dispute.dto;

import com.getit.common.time.Kst;
import com.getit.dispute.Dispute;
import com.getit.dispute.DisputeReason;
import com.getit.dispute.DisputeStatus;
import java.time.OffsetDateTime;

/**
 * 관리자 심사 큐의 항목. 정본은 docs/api/order-api.md §4다.
 *
 * <p>{@code version}과 {@code orderVersion}을 <b>둘 다</b> 싣는다. 판정 명령이 그 둘을 함께
 * 요구하므로, 목록이 주면 관리자 콘솔이 판정 전에 상세를 다시 읽지 않아도 된다.
 *
 * <p>{@code evidenceCount}는 개수만이다. 파일 목록과 경로는 상세 조회에서 읽는다.
 */
public record AdminDisputeItem(
        Long id,
        Long orderId,
        DisputeReason reason,
        DisputeStatus status,
        int version,
        int orderVersion,
        EvidenceCount evidenceCount,
        OffsetDateTime createdAt) {

    public static AdminDisputeItem of(
            Dispute dispute, int orderVersion, int imageCount, int videoCount) {

        return new AdminDisputeItem(
                dispute.getId(),
                dispute.getOrderId(),
                dispute.getReason(),
                dispute.getStatus(),
                dispute.getVersion(),
                orderVersion,
                new EvidenceCount(imageCount, videoCount),
                Kst.at(dispute.getCreatedAt()));
    }

    public record EvidenceCount(int images, int videos) {
    }
}
