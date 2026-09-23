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
 * <p>구역은 2026-09-23부터 복수 선택 조건 {@code zones}다({@code AP-REG-001}). 단수 {@code zone}은
 * 여전히 스키마에 없는 필드라 {@code fail-on-unknown-properties}가 400으로 끊는다.
 */
public record CreateAgentRequest(
        Long performanceId,
        Long sessionId,
        Integer maxUnitPrice,
        Integer quantity,
        Long paymentMethodId,
        String seatType,
        List<String> seatGrades,
        Integer minFloor,
        Integer maxFloor,
        List<String> zones,
        Integer minRowNo,
        Integer maxRowNo,
        Integer minFrontNumber,
        Integer maxFrontNumber,
        Boolean adjacentOnly,
        List<String> deliveryMethods,
        BigDecimal minSellerReviewScore,
        OffsetDateTime expiresAt) {
}
