package com.getit.agent.dto;

import java.time.OffsetDateTime;

/**
 * {@code POST /api/automatic-purchases/{agentId}/extend} 요청.
 *
 * <p>{@code expiresAt}은 <b>연장 요청 시각을 기준으로</b> 다시
 * {@code min(now + 24h, 공연 마지막 회차 시작시각)} 이내여야 한다({@code AP-REG-003}).
 * 자동 연장은 존재하지 않는다({@code AP-REG-006}).
 */
public record ExtendAgentRequest(Integer version, OffsetDateTime expiresAt) {
}
