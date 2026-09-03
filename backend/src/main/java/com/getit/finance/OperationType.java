package com.getit.finance;

/**
 * SSAFY 금융망 작업 종류. ERD §3의 고정 값 넷이다.
 *
 * <p>토스페이먼츠 경계({@code payment_method}·{@code payment}·{@code refund})는 이 테이블을
 * <b>전혀 쓰지 않는다</b>. 각자의 {@code provider_idempotency_key}로 재시도한다.
 */
public enum OperationType {

    ACCOUNT_AUTH_OPEN,

    ACCOUNT_AUTH_CHECK,

    /** 판매자 정산 이체. mutation이므로 {@code PREPARED}에서만 발행한다. */
    ACCOUNT_TRANSFER,

    /** 유실 응답 대사용 거래 내역 조회. 원 작업을 {@code parent_operation_id}로 참조한다. */
    HISTORY_LOOKUP
}
