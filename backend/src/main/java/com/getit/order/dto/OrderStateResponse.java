package com.getit.order.dto;

import com.getit.order.Order;
import com.getit.order.OrderStatus;
import java.time.OffsetDateTime;

/**
 * 발송 표시의 응답. 바뀐 것과 식별자만 담는다.
 *
 * <p>{@code autoConfirmAt}을 함께 싣는 이유는 그것이 <b>바뀌지 않았다</b>는 것을 보여주기
 * 위해서다. 발송 표시가 확정 시각을 앞당긴다고 오해하기 쉬운 자리다({@code AP-ORDER-003}).
 */
public record OrderStateResponse(
        Long id, OrderStatus status, int version, OffsetDateTime autoConfirmAt) {

    public static OrderStateResponse of(Order order, OffsetDateTime autoConfirmAt) {
        return new OrderStateResponse(order.getId(), order.getStatus(), order.getVersion(), autoConfirmAt);
    }
}
