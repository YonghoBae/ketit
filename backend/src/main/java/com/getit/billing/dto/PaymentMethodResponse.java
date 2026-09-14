package com.getit.billing.dto;

import com.getit.billing.PaymentMethod;
import com.getit.billing.PaymentMethodStatus;
import com.getit.billing.Revocation;

/**
 * 정본 결제수단 표현. 필드 집합의 정본은 docs/api/trade-api.md §2.1이며 <b>일곱 개로 고정</b>이다.
 *
 * <p>{@code billingKey}·{@code providerIdempotencyKey}·{@code revocationRequestedAt}과 제공자
 * 원문은 어떤 응답에도 없다(§1.8).
 *
 * <p>에이전트가 이 결제수단을 고를 수 있는 조건은 {@code status = ACTIVE && revocation = NONE}이며,
 * 그것이 내부 불변식과 정확히 대응한다(ERD §3.5).
 */
public record PaymentMethodResponse(
        Long id,
        String issuerCode,
        String cardType,
        String maskedNumber,
        String alias,
        PaymentMethodStatus status,
        int version,
        Revocation revocation) {

    public static PaymentMethodResponse of(PaymentMethod method) {
        return new PaymentMethodResponse(
                method.getId(),
                method.getIssuerCode(),
                method.getCardType(),
                method.getMaskedNumber(),
                method.getAlias(),
                method.getStatus(),
                method.getVersion(),
                method.revocation());
    }
}
