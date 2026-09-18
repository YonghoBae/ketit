package com.getit.billing.dto;

import com.getit.billing.PaymentMethod;
import com.getit.billing.PaymentMethodStatus;
import com.getit.billing.Revocation;
import java.util.List;

/**
 * 해지 응답. §2.1의 일곱 필드에 <b>이 호출의 결과 보고</b> 둘을 더한 형태다 —
 * 리소스 표현의 일부가 아니다(trade-api.md §2 DELETE).
 *
 * @param terminatedAgentIds 즉시 {@code PAYMENT_METHOD_INVALID}로 종료된 에이전트
 * @param deferredAgentIds   {@code PAYMENT_PENDING}이라 해지를 미루게 만든 에이전트.
 *                           비어 있지 않으면 {@code revocation}이 {@code DEFERRED}다
 */
public record PaymentMethodRevocationResponse(
        Long id,
        String issuerCode,
        String cardType,
        String maskedNumber,
        String alias,
        PaymentMethodStatus status,
        int version,
        Revocation revocation,
        List<Long> terminatedAgentIds,
        List<Long> deferredAgentIds) {

    public static PaymentMethodRevocationResponse of(
            PaymentMethod method, List<Long> terminatedAgentIds, List<Long> deferredAgentIds) {
        return new PaymentMethodRevocationResponse(
                method.getId(),
                method.getIssuerCode(),
                method.getCardType(),
                method.getMaskedNumber(),
                method.getAlias(),
                method.getStatus(),
                method.getVersion(),
                method.revocation(),
                List.copyOf(terminatedAgentIds),
                List.copyOf(deferredAgentIds));
    }
}
