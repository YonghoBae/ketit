package com.getit.billing.dto;

import jakarta.validation.constraints.Size;

/**
 * 별칭 수정 또는 카드 교체. 정본은 docs/api/trade-api.md §2 PATCH다.
 *
 * <p>카드 교체 필드 다섯은 함께 오거나 함께 없어야 한다. 하나도 없고 {@code alias}도 없으면
 * 422다 — 바꿀 것이 없는 요청은 성공이 아니다.
 *
 * <p>{@code version}이 {@code Integer}인 이유는 누락이 422가 아니라 400
 * {@code VERSION_REQUIRED}이기 때문이다(§1.4).
 */
public record UpdatePaymentMethodRequest(
        Integer version,
        @Size(min = 1, max = 30) String alias,
        String cardNumber,
        String cardExpirationYear,
        String cardExpirationMonth,
        String cardPassword,
        String customerIdentityNumber) {

    public boolean hasAnyCardField() {
        return cardNumber != null || cardExpirationYear != null || cardExpirationMonth != null
                || cardPassword != null || customerIdentityNumber != null;
    }

    public boolean hasAllCardFields() {
        return cardNumber != null && cardExpirationYear != null && cardExpirationMonth != null
                && cardPassword != null && customerIdentityNumber != null;
    }

    @Override
    public String toString() {
        return "UpdatePaymentMethodRequest[version=%s, alias=%s, 카드정보 비노출]"
                .formatted(version, alias);
    }
}
