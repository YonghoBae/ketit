package com.getit.payment;

/**
 * 결제 상태. 정본은 docs/requirements/automatic-purchase-requirements.md §3이며 <b>동결</b>이다.
 *
 * <p>{@code UNKNOWN}이 실패가 아니라는 것이 이 어휘의 핵심이다. 제공자 응답이 유실됐을 때
 * {@code FAILED}로 적으면 이미 승인된 돈을 놓치고 매물을 다시 판다. 그래서 미확정을 별도
 * 상태로 둔다({@code AP-PAY-005}).
 */
public enum PaymentStatus {

    /** 선점 트랜잭션이 만든 최초 상태. 아직 승인을 발행하지 않았다. */
    REQUESTED,

    /** 승인 응답이 유실됐다. 매물·에이전트는 {@code PAYMENT_PENDING}을 유지한다. */
    UNKNOWN,

    /** 재시도·조회로도 판별하지 못했다. 관리자만 해소한다({@code AP-PAY-007}). */
    REVIEW_REQUIRED,

    SUCCEEDED,

    FAILED,

    /** 승인 후 확정에 실패해 카드 취소로 상쇄됐다({@code AP-PAY-008}). */
    CANCELLED;

    /**
     * §1.13의 사용자 노출 상태. {@code REQUESTED}와 {@code UNKNOWN}이 하나로 합쳐진다.
     *
     * <p>여기 한 곳에만 둔다 — 결제 상세와 관리자 대사가 같은 어휘를 써야 하고, 두 곳에 적으면
     * 반드시 갈라진다.
     */
    public String userState() {
        return switch (this) {
            case REQUESTED, UNKNOWN -> "AWAITING_RESULT";
            case SUCCEEDED -> "PAID";
            case FAILED -> "FAILED";
            case REVIEW_REQUIRED -> "UNDER_REVIEW";
            case CANCELLED -> "OFFSET_BY_REFUND";
        };
    }

    /** 같은 결제수단의 승인을 직렬화할 때 "진행 중"으로 세는 상태({@code AP-PAY-002}). */
    public boolean isOpen() {
        return this == REQUESTED || this == UNKNOWN;
    }

    public boolean isTerminal() {
        return this == SUCCEEDED || this == FAILED || this == CANCELLED;
    }
}
