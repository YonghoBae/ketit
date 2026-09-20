package com.getit.billing;

/**
 * 해지 진행 상태. <b>컬럼이 아니라 파생값이다</b> — {@code revocation_requested_at}과
 * {@code status}에서 계산한다(trade-api.md §2.1).
 *
 * <p>원 시각을 노출하지 않는 이유는 그것이 내부 스케줄링 정보이기 때문이다. 사용자에게
 * 필요한 것은 "지금 이 카드를 새 자동구매에 쓸 수 있는가"뿐이다.
 */
public enum Revocation {

    /** 해지 요청이 없다. 나머지 조건이 맞으면 에이전트가 선택할 수 있다. */
    NONE,

    /** 해지를 요청했지만 {@code PAYMENT_PENDING} 에이전트 때문에 미뤄졌다. 새로 선택할 수 없다. */
    DEFERRED,

    /** 해지가 끝났다. */
    COMPLETED
}
