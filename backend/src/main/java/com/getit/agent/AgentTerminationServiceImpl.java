package com.getit.agent;

import com.getit.contract.AgentTerminationService;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * {@link AgentTerminationService} 구현. 결제수단 해지가 호출한다({@code AP-REG-008}).
 *
 * <p>{@code ix_agent_payment_method (payment_method_id, status)}로 찾는다. 종결 상태
 * 에이전트는 대상이 아니다 — 이미 끝난 것을 다시 끝낼 수 없다.
 */
@Service
public class AgentTerminationServiceImpl implements AgentTerminationService {

    private final AgentRepository agentRepository;

    public AgentTerminationServiceImpl(AgentRepository agentRepository) {
        this.agentRepository = agentRepository;
    }

    @Override
    @Transactional
    public TerminationResult terminateFor(Long paymentMethodId) {
        List<Long> terminated = new ArrayList<>();
        List<Long> pending = new ArrayList<>();

        for (Agent agent : agentRepository.findByPaymentMethodIdAndStatusIn(
                paymentMethodId, List.of(AgentStatus.ACTIVE, AgentStatus.PAYMENT_PENDING))) {
            if (agent.getStatus() == AgentStatus.ACTIVE) {
                // version이 함께 오르는 것은 @Version의 정상 동작이다. 사용자가 들고 있던
                // 토큰이 무효가 되는 것이 맞다 — 그 에이전트는 더 이상 진행하지 않는다.
                agent.invalidatePaymentMethod();
                terminated.add(agent.getId());
            } else {
                // 결제가 진행 중이다. 여기서 끊으면 승인 결과를 받을 주체가 사라진다.
                pending.add(agent.getId());
            }
        }
        return new TerminationResult(List.copyOf(terminated), List.copyOf(pending));
    }
}
