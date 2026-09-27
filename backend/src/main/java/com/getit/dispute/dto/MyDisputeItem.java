package com.getit.dispute.dto;

import com.getit.dispute.DisputeReason;
import com.getit.dispute.DisputeResolution;
import com.getit.dispute.DisputeStatus;
import java.time.OffsetDateTime;

/**
 * 로그인한 구매자가 접수한 분쟁 목록 항목. 정본은 docs/api/order-api.md의 {@code GET /api/disputes}다.
 *
 * <p>{@code performanceTitle}·{@code sessionStartsAt}은 주문 목록({@code listing.performanceTitle}·
 * {@code listing.sessionStartsAt})과 관리자 큐({@code sessionStartsAt})의 이름을 그대로 쓴다.
 */
public record MyDisputeItem(
        Long id,
        Long orderId,
        DisputeReason reason,
        DisputeStatus status,
        DisputeResolution resolution,
        OffsetDateTime createdAt,
        String performanceTitle,
        OffsetDateTime sessionStartsAt) {
}
