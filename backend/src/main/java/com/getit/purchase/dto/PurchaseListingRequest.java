package com.getit.purchase.dto;

/**
 * 수동구매 요청. 정본은 docs/api/trade-api.md §4의 첫 엔드포인트다.
 *
 * <p><b>{@code quantity}가 없다.</b> 부분 구매가 없으므로 매물의 매수 전체가 거래 단위다
 * ({@code AP-MATCH-007}, §4.2). 매수를 받으면 "2매 중 1매만"을 표현할 수 있게 되어 버린다.
 *
 * <p><b>{@code orderId}도 없다.</b> 그 값은 서버가 선점 트랜잭션에서 채번하는
 * {@code payment.provider_order_id}이며 클라이언트가 보내는 값이 아니다.
 *
 * <p>카드 원문·CVC를 받는 필드는 앞으로도 생기지 않는다. 카드 입력은 프론트 결제위젯이
 * 전담하고 서버는 그 결과 키만 받는다.
 *
 * <p>카드 청구액이 0보다 크면 {@code paymentKey}와 {@code paymentMethodId} 중
 * <b>정확히 하나</b>만 온다. 둘 다 오거나 둘 다 없으면 422다. 포인트로 총액을 다 내면
 * 카드 청구액이 0이므로 <b>둘 다 없다</b>.
 *
 * @param paymentKey        위젯이 발급한 결제 키. 등록 카드로 내거나 포인트로 전액을 내면
 *                          보내지 않는다
 * @param paymentMethodId   등록해 둔 결제수단. 위젯으로 내거나 포인트로 전액을 내면 보내지
 *                          않는다. 본인 소유의 {@code ACTIVE} 결제수단이어야 한다
 * @param amount            클라이언트가 계산한 카드 청구액. 위젯 경로에서는 위젯이 확정한
 *                          금액이고 등록 카드 경로에서는 화면이 보여 준 금액이다. 어느 쪽이든
 *                          서버 계산과 다르면 422 {@code AMOUNT_MISMATCH}
 * @param expectedUnitPrice 사용자가 화면에서 본 단가. 다르면 409 {@code PRICE_CHANGED}.
 *                          더치 매물은 {@code version}이 그대로여도 값이 달라지므로 필요하다
 */
public record PurchaseListingRequest(
        String paymentKey,
        Long paymentMethodId,
        Integer amount,
        String deliveryMethod,
        Integer expectedUnitPrice,
        Integer pointsUsed) {
}
