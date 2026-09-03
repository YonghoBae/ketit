package com.getit.account.dto;

import com.getit.account.SellerViolationReader.ViolationRow;
import com.getit.common.time.Kst;
import java.time.OffsetDateTime;

/**
 * 위반 기록 한 항목. 형태의 정본은 docs/api/account-api.md §6이다.
 *
 * <p>{@code type}은 {@code FALSE_ADJACENCY} 하나뿐이고(ERD §3.18), 영구 정지를 만든 기록의
 * {@code suspendedUntil}은 {@code null}이다.
 */
public record ViolationItem(
        Long id,
        String type,
        int sequenceNo,
        Long disputeId,
        Long resolvedBy,
        OffsetDateTime suspendedUntil,
        OffsetDateTime createdAt) {

    public static ViolationItem of(ViolationRow row) {
        return new ViolationItem(
                row.id(),
                row.type(),
                row.sequenceNo(),
                row.disputeId(),
                row.resolvedBy(),
                Kst.at(row.suspendedUntil()),
                Kst.at(row.createdAt()));
    }
}
