package com.getit.agent.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.getit.payment.Payment;

/**
 * 에이전트 응답에 실리는 결제 요약. 정본은 docs/api/trade-api.md §3.1과 목록·상세 예시다.
 *
 * <p><b>왜 필요한가.</b> 종결 사유가 상태 하나로는 갈리지 않는다. {@code PAYMENT_FAILED}는
 * 카드가 거절된 경우와, 승인은 성공했는데 주문을 만들지 못해 상쇄된 경우({@code AP-PAY-008})가
 * 같은 값으로 뭉친다. 둘은 사용자가 할 일이 다르므로 화면이 구별할 수 있어야 한다 —
 * 그 구별자가 {@code state}({@code FAILED} 대 {@code OFFSET_BY_REFUND})다.
 *
 * <p>제공자 식별자는 하나도 싣지 않는다({@code AP-NOTIFY-003}, trade-api.md §1.8).
 * {@link com.getit.payment.dto.PaymentDetailResponse}를 재사용하지 않는 이유는 그쪽이
 * 관리자 전용 {@code listingVersion}까지 들고 있어 노출 범위가 다르기 때문이다.
 *
 * <p>목록은 세 필드만 싣는다(§3의 목록 예시). 나머지는 상세에서만 채우므로 {@code null}일 때
 * 아예 빠진다 — 응답 전역 설정이 {@code default-property-inclusion: always}라 필드마다 적는다.
 */
public record AgentPaymentSummary(
        Long id,
        String state,
        @JsonInclude(JsonInclude.Include.NON_NULL) Integer unitPrice,
        @JsonInclude(JsonInclude.Include.NON_NULL) Integer quantity,
        @JsonInclude(JsonInclude.Include.NON_NULL) Integer shippingFee,
        int totalAmount,
        @JsonInclude(JsonInclude.Include.NON_NULL) Long listingId) {

    /** 목록용 — `{id, state, totalAmount}`. */
    public static AgentPaymentSummary listItem(Payment payment) {
        return new AgentPaymentSummary(
                payment.getId(), payment.getStatus().userState(),
                null, null, null, payment.getTotalAmount(), null);
    }

    /** 상세용 — 매물과 금액 내역까지 싣는다. */
    public static AgentPaymentSummary detail(Payment payment) {
        return new AgentPaymentSummary(
                payment.getId(), payment.getStatus().userState(),
                payment.getUnitPrice(), payment.getQuantity(), payment.getShippingFee(),
                payment.getTotalAmount(), payment.getListingId());
    }
}
