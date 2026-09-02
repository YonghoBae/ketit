package com.getit.agent.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * {@code POST /api/automatic-purchases} 요청. 정본은 docs/api/trade-api.md §3이다.
 *
 * <p>필수는 {@code performanceId}·{@code maxUnitPrice}·{@code quantity}·{@code paymentMethodId}
 * ·{@code expiresAt} 다섯이다. 나머지는 생략하면 "제한 없음"이 된다.
 *
 * <p>값 검증은 Bean Validation이 아니라 {@code AgentValidator}가 한다. §3.2가 필드마다 고유
 * 오류코드를 규정해서({@code ADJACENCY_NOT_APPLICABLE} 등) 표준 애너테이션으로는 그 코드를
 * 낼 수 없기 때문이다.
 *
 * <p>구역({@code zone})은 에이전트 조건에 존재하지 않는다. 스키마에 없는 필드이므로
 * {@code fail-on-unknown-properties}가 400으로 끊는다(설계 §7.2, {@code ZONE_NOT_A_CONDITION}).
 */
public record CreateAgentRequest(
        Long performanceId,
        Long sessionId,
        Integer maxUnitPrice,
        Integer quantity,
        Long paymentMethodId,
        String seatType,
        List<String> seatGrades,
        List<Integer> floors,
        Integer maxFrontNumber,
        Boolean adjacentOnly,
        List<String> deliveryMethods,
        BigDecimal minSellerReviewScore,
        OffsetDateTime expiresAt) {
}
