package com.getit.purchase.dto;

/**
 * 제안가 결제 요청. 정본은 docs/api/trade-api.md §4의 두 번째 엔드포인트다.
 *
 * <p>수동구매와 달리 {@code expectedUnitPrice}가 없다. 단가가 {@code price_offer.offered_price}로
 * 고정돼 있어 체결 시각에 달라질 여지가 없기 때문이다.
 */
public record PurchaseOfferRequest(
        String paymentKey,
        Integer amount,
        String deliveryMethod,
        Integer pointsUsed) {
}
