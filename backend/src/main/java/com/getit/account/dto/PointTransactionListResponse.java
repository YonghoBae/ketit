package com.getit.account.dto;

import java.util.List;

/**
 * 포인트 원장 목록. 커서 세 필드가 전부다(account-api.md §8).
 *
 * <p>잔액을 여기 싣지 않는다 — {@code GET /api/users/me}의 {@code pointBalance}가 정본이고
 * 두 곳에 두면 갈라진다.
 */
public record PointTransactionListResponse(
        List<PointTransactionItem> items, String nextCursor, boolean hasNext) {
}
