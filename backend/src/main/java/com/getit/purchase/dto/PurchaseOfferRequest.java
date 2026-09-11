package com.getit.purchase.dto;

/**
 * 제안가 결제 요청. 정본은 docs/api/trade-api.md §4의 두 번째 엔드포인트다.
 *
 * <p>수동구매와 달리 {@code expectedUnitPrice}가 없다. 단가가 {@code price_offer.offered_price}로
 * 고정돼 있어 체결 시각에 달라질 여지가 없기 때문이다.
 *
 * <p>카드 청구액이 0보다 크면 {@code paymentKey}와 {@code paymentMethodId} 중
 * <b>정확히 하나</b>만 온다. 둘 다 오거나 둘 다 없으면 422다. 포인트로 총액을 다 내면
 * 카드 청구액이 0이므로 <b>둘 다 없다</b>.
 *
 * @param paymentKey      위젯이 발급한 결제 키
 * @param paymentMethodId 등록해 둔 본인 소유의 {@code ACTIVE} 결제수단
 */
public record PurchaseOfferRequest(
        String paymentKey,
        Long paymentMethodId,
        Integer amount,
        String deliveryMethod,
        Integer pointsUsed) {
}
