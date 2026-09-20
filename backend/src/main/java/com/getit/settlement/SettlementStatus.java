package com.getit.settlement;

/**
 * 정산 상태. 정본은 docs/requirements/automatic-purchase-requirements.md §3이며 <b>동결</b>이다.
 *
 * <p>{@code payment}·{@code refund}와 같은 다섯 값을 쓴다. 세 경계가 같은 어휘를 쓰는 것이
 * 의도다 — "미확정"과 "관리자 확인 필요"를 구분하는 문제는 세 곳 모두 같은 모양이다.
 */
public enum SettlementStatus {

    REQUESTED,

    /** 이체를 발행했으나 응답을 잃었다. 실패가 아니므로 재이체하지 않는다. */
    UNKNOWN,

    SUCCEEDED,

    FAILED,

    REVIEW_REQUIRED
}
