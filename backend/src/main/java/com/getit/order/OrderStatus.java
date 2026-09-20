package com.getit.order;

/**
 * 주문 상태. 정본은 docs/requirements/automatic-purchase-requirements.md §3이며 <b>동결</b>이다.
 *
 * <p>{@code S15P21B105-44}가 쓰는 것은 {@code PAID} 하나뿐이다. 나머지 전이는 주문 상태 전이
 * 티켓({@code S15P21B105-46})과 자동확정·정산 티켓({@code S15P21B105-49})이 채운다. 그래도
 * 어휘 전체를 지금 두는 이유는, 값을 나눠서 추가하면 반드시 두 곳이 갈라지기 때문이다.
 */
public enum OrderStatus {

    /** 카드 승인이 확정된 직후. 대금은 논리적 에스크로로 보유한다({@code AP-ORDER-001}). */
    PAID,

    TICKET_SENT,

    CONFIRMED,

    REFUND_PENDING,

    CANCELLED,

    DISPUTED,

    REFUNDED
}
