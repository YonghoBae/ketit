package com.getit.contract;

/**
 * 외부 제공자 호출의 판정 결과.
 *
 * <p>{@link #UNKNOWN}이 이 열거형의 존재 이유다. 결제·이체는 "성공/실패" 둘로 끝나지 않고
 * <b>결과를 알 수 없는 상태</b>가 실제로 발생한다. 그때 원 호출을 재전송하면 이중 승인이 되므로,
 * 호출자는 {@code UNKNOWN}을 받으면 재시도가 아니라 <b>조회 기반 복구</b>로 넘어가야 한다
 * (trade-api.md §1.7).
 */
public enum ProviderOutcome {

    /** 제공자가 성공을 확정했다. */
    SUCCEEDED,

    /** 제공자가 명확히 거절했다. 같은 요청을 새 키로 다시 시도할 수 있다. */
    FAILED,

    /**
     * 결과를 판별하지 못했다. <b>원 호출을 재전송하지 않는다.</b>
     * 같은 멱등키로 재시도하거나 조회로 확인하고, 그래도 안 되면 {@code REVIEW_REQUIRED}로 넘긴다.
     */
    UNKNOWN
}
