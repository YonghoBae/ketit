package com.getit.refund;

/**
 * 환불 상태. 정본은 docs/requirements/automatic-purchase-requirements.md §3이며 <b>동결</b>이다.
 * {@code payment}·{@code settlement}와 같은 다섯 값이다.
 */
public enum RefundStatus {

    REQUESTED,

    UNKNOWN,

    SUCCEEDED,

    FAILED,

    REVIEW_REQUIRED;

    /** 더 이상 손대지 않는 상태. 재전송·재확정 대상이 아니다. */
    public boolean isTerminal() {
        return this == SUCCEEDED || this == FAILED;
    }
}
