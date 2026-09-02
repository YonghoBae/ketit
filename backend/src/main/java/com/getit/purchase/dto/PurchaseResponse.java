package com.getit.purchase.dto;

import java.time.OffsetDateTime;

/**
 * 구매 결과 스냅샷. 정본은 docs/api/trade-api.md §4다.
 *
 * <p>같은 표현이 두 HTTP 상태를 쓴다.
 * <ul>
 *   <li><b>201</b> — 승인이 명확히 성공했다. {@code orderId}·{@code orderStatus}가 채워진다.</li>
 *   <li><b>202</b> — 승인 결과가 불명확하다. <b>주문을 만들지 않고</b> 매물을 잡아 둔 채
 *       관리자 대사를 기다린다({@code ESCROW-BUY-005}). {@code orderId}는 {@code null}이고
 *       {@code paymentState}는 이미 전이된 {@code UNDER_REVIEW}다.</li>
 * </ul>
 *
 * <p>{@code autoConfirmAt}은 컬럼이 아니라 파생값이다 — 공연 회차 시작시각 + 24시간
 * ({@code AP-ORDER-003}). 거래방식이나 판매자의 발송 표시는 이 시각을 바꾸지 않는다.
 *
 * @param priceOfferId 제안가 결제에서만 채워진다. 수동구매는 {@code null}
 */
public record PurchaseResponse(
        Long orderId,
        String orderStatus,
        Long paymentId,
        String paymentState,
        Long priceOfferId,
        Long listingId,
        int unitPrice,
        int quantity,
        int shippingFee,
        int totalAmount,
        int pointsUsed,
        String deliveryMethod,
        OffsetDateTime autoConfirmAt,
        Integer version) {
}
