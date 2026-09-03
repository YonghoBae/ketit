package com.getit.finance;

/**
 * 이 작업이 딸린 애그리게이트. 둘뿐이며 <b>둘 다 SSAFY 금융망 경계다</b>.
 *
 * <p>2026-09-01 개정으로 카드결제가 토스페이먼츠로 옮겨가면서 {@code PAYMENT}·{@code REFUND}·
 * {@code PAYMENT_METHOD}가 이 목록에서 빠졌다.
 */
public enum OwnerType {

    /** BE-1의 1원 인증. */
    LINKED_ACCOUNT,

    /** BE-2의 판매자 정산 이체. */
    SETTLEMENT
}
