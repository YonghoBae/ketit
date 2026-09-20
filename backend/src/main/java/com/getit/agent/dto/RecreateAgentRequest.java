package com.getit.agent.dto;

import java.time.OffsetDateTime;

/**
 * {@code POST /api/automatic-purchases/{agentId}/recreate} 요청.
 *
 * <p>수정이 아니라 <b>별개의 생성 명령</b>이다. 원본은 종결 상태와 {@code version}을 그대로
 * 유지하므로 {@code version}을 요구하지 않는다.
 *
 * @param expiresAt       필수. 원본의 만료시각은 이미 지났을 수 있어 항상 새로 지정한다
 * @param paymentMethodId 생략하면 원본의 결제수단을 그대로 쓴다. 어느 경우든 사용 가능 여부를 검증한다
 */
public record RecreateAgentRequest(OffsetDateTime expiresAt, Long paymentMethodId) {
}
