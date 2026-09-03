package com.getit.contract;

import java.util.List;

/**
 * 결제수단 해지가 에이전트에 미치는 효과. <b>구현은 BE-2(자동구매), 호출은 BE-1(결제수단)이다.</b>
 *
 * <p>{@code agent} 테이블의 쓰기 소유자가 BE-2이므로 BE-1이 직접 UPDATE 하지 않는다. 상태 전이
 * 규칙이 두 벌이 되면 그 순간 어느 쪽이 맞는지 알 수 없게 된다(패키지 주석 참조).
 */
public interface AgentTerminationService {

    /**
     * 그 결제수단을 참조하는 에이전트를 정리한다({@code AP-REG-008}).
     *
     * <p>{@code ACTIVE}는 <b>즉시</b> {@code PAYMENT_METHOD_INVALID}로 종료한다.
     * {@code PAYMENT_PENDING}은 건드리지 않고 식별자만 돌려준다 — 결제 결과가 확정된 뒤에
     * 종결되며, 그때까지 결제수단 해지가 미뤄진다.
     *
     * <p>호출자의 트랜잭션 안에서 실행된다. 외부 호출을 하지 않는다.
     *
     * @return 즉시 종료한 에이전트와, 결제 확정을 기다리는 에이전트
     */
    TerminationResult terminateFor(Long paymentMethodId);

    /**
     * @param terminatedAgentIds 이 호출이 {@code PAYMENT_METHOD_INVALID}로 종료한 에이전트
     * @param pendingAgentIds    {@code PAYMENT_PENDING}이라 손대지 않은 에이전트. 비어 있지 않으면
     *                           호출자는 해지를 지연해야 한다
     */
    record TerminationResult(List<Long> terminatedAgentIds, List<Long> pendingAgentIds) {

        public boolean hasPending() {
            return !pendingAgentIds.isEmpty();
        }
    }
}
