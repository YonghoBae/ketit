package com.getit.agent.dto;

import com.getit.agent.Agent;
import com.getit.agent.AgentStatus;
import com.getit.agent.PaymentMethodReader;
import com.getit.common.time.Kst;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 에이전트 표현. 정본은 docs/api/trade-api.md §3.1이다.
 *
 * <p>불변식 둘을 지킨다.
 * <ul>
 *   <li>복수 선택 조건 {@code seatGrades}·{@code zones}·{@code deliveryMethods}는
 *       <b>절대 {@code null}이 아니다.</b> {@code []}가 제한 없음이다.</li>
 *   <li>{@code orderId}는 {@code status = DONE}일 때만 non-null이다.</li>
 * </ul>
 *
 * @param sourceAgentId 재생성의 원본 식별자({@code agent.source_agent_id}). 직접 등록한
 *     에이전트는 {@code null}. 재생성 응답에서만 채워지는 휘발성 필드가 아니다 — 목록·상세에도
 *     그대로 실려, 이미 재생성된 원본에서 프런트가 재생성 버튼을 숨길 수 있다
 * @param recreated 이 에이전트를 원본으로 한 재생성본이 있는가({@code AP-REG-007}). 재생성본이
 *     숨겨졌거나({@code AP-REG-011}) 다른 페이지에 있어도 참이다 — 목록의 {@code sourceAgentId}만으로는
 *     화면이 그 경우를 알아볼 수 없다
 * @param paymentMethod 상세 조회에서만 채운다. 목록에서는 {@code null}이라 응답이 가벼워진다
 * @param allowedActions §1.13의 "허용 다음 행동". 여기 없는 조작은 이 API에 존재하지 않는다
 */
public record AgentResponse(
        Long id,
        Long sourceAgentId,
        boolean recreated,
        AgentStatus status,
        int version,
        Long performanceId,
        Long sessionId,
        Integer maxUnitPrice,
        Integer quantity,
        Long paymentMethodId,
        PaymentMethodReader.Summary paymentMethod,
        String seatType,
        List<String> seatGrades,
        Integer minFloor,
        Integer maxFloor,
        List<String> zones,
        Integer minRowNo,
        Integer maxRowNo,
        Integer minFrontNumber,
        Integer maxFrontNumber,
        boolean adjacentOnly,
        List<String> deliveryMethods,
        BigDecimal minSellerReviewScore,
        OffsetDateTime expiresAt,
        OffsetDateTime createdAt,
        Long orderId,
        AgentPaymentSummary payment,
        List<String> allowedActions) {

    /** 목록용. 결제수단 요약과 {@code allowedActions}를 싣지 않는다. */
    public static AgentResponse listItem(
            Agent agent, AgentPaymentSummary payment, Long orderId, boolean recreated) {
        return build(agent, recreated, null, orderId, payment, false);
    }

    /** 생성·수정 응답. 결제수단 요약은 싣지 않는다(§3의 예시가 그렇다). */
    public static AgentResponse created(
            Agent agent, boolean recreated, Long orderId, AgentPaymentSummary payment) {
        return build(agent, recreated, null, orderId, payment, false);
    }

    /** 상세 조회. 결제수단 요약과 허용 다음 행동을 함께 싣는다. */
    public static AgentResponse detail(
            Agent agent, boolean recreated, PaymentMethodReader.Summary paymentMethod, Long orderId,
            AgentPaymentSummary payment) {
        return build(agent, recreated, paymentMethod, orderId, payment, true);
    }

    private static AgentResponse build(
            Agent agent,
            boolean recreated,
            PaymentMethodReader.Summary paymentMethod,
            Long orderId,
            AgentPaymentSummary payment,
            boolean withAllowedActions) {

        return new AgentResponse(
                agent.getId(),
                agent.getSourceAgentId(),
                recreated,
                agent.getStatus(),
                agent.getVersion(),
                agent.getPerformanceId(),
                agent.getSessionId(),
                agent.getMaxUnitPrice(),
                agent.getQuantity(),
                agent.getPaymentMethodId(),
                paymentMethod,
                agent.getSeatType(),
                agent.getSeatGrades(),
                agent.getMinFloor(),
                agent.getMaxFloor(),
                agent.getZones(),
                agent.getMinRowNo(),
                agent.getMaxRowNo(),
                agent.getMinFrontNumber(),
                agent.getMaxFrontNumber(),
                agent.isAdjacentOnly(),
                agent.getDeliveryMethods(),
                agent.getMinSellerReviewScore(),
                Kst.at(agent.getExpiresAt()),
                Kst.at(agent.getCreatedAt()),
                // orderId는 status = DONE일 때만 non-null이다(§3.1의 불변식).
                agent.getStatus() == AgentStatus.DONE ? orderId : null,
                // 사용자 노출 상태만 싣는다. 카드사·승인시각·제공자 식별자는 여기에 없다 —
                // 실으면 에이전트 응답이 결제 표현의 두 번째 정본이 된다(§1.8).
                payment,
                withAllowedActions ? allowedActionsFor(agent.getStatus()) : null);
    }

    /**
     * §1.13의 상태 노출 매핑을 그대로 옮긴다.
     *
     * <p>{@code PAYMENT_PENDING}이 빈 목록인 것이 중요하다 — 승인이 진행 중인 에이전트에
     * 사용자가 손댈 수 있는 것은 없다.
     */
    private static List<String> allowedActionsFor(AgentStatus status) {
        if (status == AgentStatus.ACTIVE) {
            return List.of("PATCH", "EXTEND", "CANCEL");
        }
        // 종결 상태는 전부 목록에서 숨길 수 있다(AP-REG-011). DONE은 재생성만 빠진다.
        if (status.isRecreatable()) {
            return List.of("RECREATE", "HIDE");
        }
        if (status.isHideable()) {
            return List.of("HIDE");
        }
        return List.of();
    }
}
