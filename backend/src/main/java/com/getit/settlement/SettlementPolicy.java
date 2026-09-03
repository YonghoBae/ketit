package com.getit.settlement;

/**
 * 정산 실행의 상수. 정본은 trade-api.md §6.2와 {@code AP-ORDER-008}이다.
 *
 * <p>이 영역에는 사용자 대면 오류가 없다 — 엔드포인트가 없기 때문이다(order-api.md §6.2).
 * 실패는 예외가 아니라 {@code settlement.status}로 드러나고 관리자 대사로 넘어간다.
 */
public final class SettlementPolicy {

    /**
     * 플랫폼측 원인 실패의 자동 재시도 상한.
     *
     * <p>연속 5회 실패로 한도에 닿으면 {@code REVIEW_REQUIRED}로 올린다. 무한 재시도를 두지
     * 않기 위한 상한이다({@code AP-ORDER-008}).
     */
    public static final int MAX_RETRIES = 5;

    private SettlementPolicy() {
    }
}
