package com.getit.account.dto;

import com.getit.account.PointTransaction;
import com.getit.common.time.Kst;
import java.time.OffsetDateTime;

/**
 * 포인트 원장의 한 항목. 형태의 정본은 docs/api/account-api.md §8이다.
 *
 * @param amount 적립은 양수, 사용은 음수
 * @param reason {@code PENALTY_COMPENSATION}·{@code PURCHASE_REDEMPTION}·{@code REDEMPTION_REVERSED}
 * @param refId  {@code reason}이 가리키는 대상의 PK. 별도 타입 필드를 두지 않는다
 */
public record PointTransactionItem(
        Long id, int amount, String reason, Long refId, OffsetDateTime createdAt) {

    public static PointTransactionItem of(PointTransaction transaction) {
        return new PointTransactionItem(
                transaction.getId(),
                transaction.getAmount(),
                transaction.getReason(),
                transaction.getRefId(),
                Kst.at(transaction.getCreatedAt()));
    }
}
