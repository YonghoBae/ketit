package com.getit.finance.dto;

/**
 * 정산 대사 결과. 정본은 docs/api/trade-api.md §5
 * {@code POST /api/admin/settlements/{settlementId}/reconcile}다.
 *
 * <p><b>{@code order}는 {@code CONFIRMED}에 머물고 {@code version}이 증가하지 않는다.</b>
 * 대사 대상은 {@code settlement}이고 {@code orderVersion}은 확인에만 쓰는 값이다.
 */
public record SettlementReconcileResponse(
        Long settlementId,
        String state,
        int amount,
        AggregateRef order,
        String completedAt) {
}
