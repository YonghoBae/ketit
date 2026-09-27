package com.getit.order;

import com.getit.common.idempotency.Idempotent;
import com.getit.order.dto.CancelOrderRequest;
import com.getit.order.dto.OrderCancelResponse;
import com.getit.order.dto.OrderConfirmResponse;
import com.getit.order.dto.OrderDetailResponse;
import com.getit.order.dto.OrderStateResponse;
import com.getit.order.dto.VersionRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 사람이 일으키는 주문 상태 전이. 계약의 정본은 docs/api/trade-api.md §4다.
 *
 * <p><b>구매자 취소 경로가 없다.</b> 빠뜨린 것이 아니라 기능 자체가 존재하지 않는다
 * ({@code ESCROW-STATE-004}). 구매자가 {@code /cancel}을 부르면 소유 조건 불일치로 403이다.
 *
 * <p>{@code Idempotency-Key}는 <b>정산·환불을 만드는 두 경로에만</b> 붙는다(§1.6). 발송 표시는
 * 외부 호출도 금전 기록도 만들지 않으므로 {@code version}만 요구한다. 모든 변경이
 * {@code version}을 요구한다는 점은 셋 다 같다.
 */
@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping("/{orderId}")
    public OrderDetailResponse detail(@PathVariable Long orderId) {
        return orderService.detail(orderId);
    }

    @PostMapping("/{orderId}/ticket-sent")
    public OrderStateResponse markTicketSent(
            @PathVariable Long orderId, @RequestBody VersionRequest request) {
        return orderService.markTicketSent(orderId, request.version());
    }

    /** 판매자가 전달 완료를 누락한 경우 구매자가 실제 수령 사실을 기록한다. */
    @PostMapping("/{orderId}/ticket-received")
    public OrderStateResponse markTicketReceived(
            @PathVariable Long orderId, @RequestBody VersionRequest request) {
        return orderService.markTicketReceived(orderId, request.version());
    }

    @PostMapping("/{orderId}/confirm")
    @Idempotent(operation = "CONFIRM_ORDER", resourceType = "ORDER", idPathVariable = "orderId")
    public OrderConfirmResponse confirm(
            @PathVariable Long orderId, @RequestBody VersionRequest request) {
        return orderService.confirm(orderId, request.version());
    }

    @PostMapping("/{orderId}/cancel")
    @Idempotent(operation = "CANCEL_ORDER", resourceType = "ORDER", idPathVariable = "orderId")
    public OrderCancelResponse cancel(
            @PathVariable Long orderId, @RequestBody CancelOrderRequest request) {
        return orderService.cancel(orderId, request);
    }
}
