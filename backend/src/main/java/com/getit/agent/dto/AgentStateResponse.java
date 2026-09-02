package com.getit.agent.dto;

import com.getit.agent.Agent;
import com.getit.agent.AgentStatus;
import com.getit.common.time.Kst;
import java.time.OffsetDateTime;

/**
 * 연장·취소의 축약 응답. 정본은 docs/api/trade-api.md §3이다.
 *
 * <p>변경된 필드와 식별자만 담는다. 전체 조건은 상세 조회로 가져간다 — 바뀌지도 않은 값을
 * 매번 실어 보내면 클라이언트가 그것을 신뢰하기 시작한다.
 *
 * @param expiresAt 취소 응답에서는 {@code null}이다(취소는 만료시각을 바꾸지 않는다)
 * @param createdAt 취소 응답에서는 {@code null}이다
 */
public record AgentStateResponse(
        Long id,
        AgentStatus status,
        int version,
        OffsetDateTime expiresAt,
        OffsetDateTime createdAt) {

    /** 연장 응답 — 만료시각과 갱신된 우선순위 축을 함께 보여준다. */
    public static AgentStateResponse extended(Agent agent) {
        return new AgentStateResponse(
                agent.getId(),
                agent.getStatus(),
                agent.getVersion(),
                Kst.at(agent.getExpiresAt()),
                Kst.at(agent.getCreatedAt()));
    }

    /** 취소 응답 — 식별자와 새 상태·버전만. */
    public static AgentStateResponse cancelled(Agent agent) {
        return new AgentStateResponse(agent.getId(), agent.getStatus(), agent.getVersion(), null, null);
    }
}
