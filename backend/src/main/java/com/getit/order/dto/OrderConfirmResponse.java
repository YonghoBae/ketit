package com.getit.order.dto;

import com.getit.order.Order;
import com.getit.order.OrderStatus;
import com.getit.settlement.Settlement;

/**
 * 구매확정의 응답. 정본은 docs/api/trade-api.md §4다.
 *
 * <p>{@code settlement.state}는 내부 상태가 아니라 §1.13의 <b>노출 상태</b>다.
 * {@code UNKNOWN}을 그대로 보여주면 사용자는 정산이 실패한 줄 안다.
 */
public record OrderConfirmResponse(
        Long id, OrderStatus status, int version, SettlementSummary settlement) {

    public static OrderConfirmResponse of(Order order, Settlement settlement) {
        return new OrderConfirmResponse(
                order.getId(),
                order.getStatus(),
                order.getVersion(),
                new SettlementSummary(
                        settlement.getId(),
                        ExposedState.of(settlement.getStatus().name()),
                        settlement.getAmount()));
    }

    /** 계좌번호·기관거래고유번호·내부 요청 ID는 어떤 역할에도 노출하지 않는다(§4의 비노출 목록). */
    public record SettlementSummary(Long id, String state, int amount) {
    }
}
