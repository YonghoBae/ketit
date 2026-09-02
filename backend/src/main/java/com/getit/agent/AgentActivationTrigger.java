package com.getit.agent;

/**
 * 에이전트 활성화 트리거 — 기존 매물을 즉시 탐색한다({@code AP-MATCH-001}).
 *
 * <p>등록·수정·연장·재생성이 <b>커밋 이후</b> 이것을 부른다. 커밋 전에 부르면 아직 없는 행을
 * 매칭하게 되고, 트랜잭션 안에서 부르면 매물 행 잠금 구간에 외부 결제 호출이 끼어든다.
 *
 * <p><b>이 인터페이스는 BE-2 내부 이음매다</b> — 영역 간 접점이 아니라서
 * {@code com.getit.contract}에 두지 않았다. 구현은 매칭 엔진 티켓({@code S15P21B105-44})이
 * 소유하며, 그때까지는 {@link NoOpAgentActivationTrigger}가 아무것도 하지 않는다.
 *
 * <p>그 결과 <b>지금은 등록 응답이 항상 {@code ACTIVE}다.</b> trade-api.md §3의 POST 응답 표
 * (체결 시 {@code DONE}·{@code PAYMENT_FAILED}·{@code PAYMENT_PENDING})는 매칭 엔진이 붙어야
 * 완성된다.
 */
public interface AgentActivationTrigger {

    /**
     * 이 에이전트로 즉시 매칭을 시도한다.
     *
     * @param agentId 방금 커밋된 에이전트
     */
    void activate(Long agentId);
}
