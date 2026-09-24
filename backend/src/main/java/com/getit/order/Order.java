package com.getit.order;

import com.getit.common.jpa.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

/**
 * 주문. 스키마 정본은 docs/erd/getit-erd.md, 전이 정본은 §5.4다.
 *
 * <p>테이블 이름이 {@code order}라 예약어와 겹친다. 백틱 인용은 {@code @Table}이 처리하며,
 * 직접 SQL을 쓸 때는 항상 {@code `order`}로 감싼다.
 *
 * <p>세 유니크 제약({@code ux_order_payment}·{@code ux_order_listing}·{@code ux_order_agent})이
 * 이중 판매·이중 승인의 <b>마지막 방어선</b>이다(ERD §4.2). 애플리케이션 로직이 전부 틀려도
 * 이 셋이 두 번째 주문을 거절한다 — 그래서 여기서 그 제약을 우회하는 조회를 두지 않는다.
 *
 * <p>컬럼 정본은 {@code price}이며 API의 {@code unitPrice}가 이 컬럼에 대응한다. API 명세
 * §1.9의 "컬럼명과 필드명이 같다" 규칙의 <b>유일한 예외</b>다.
 */
@Entity
@Table(name = "`order`")
public class Order extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "payment_id", nullable = false)
    private Long paymentId;

    @Column(name = "listing_id", nullable = false)
    private Long listingId;

    @Column(name = "buyer_id", nullable = false)
    private Long buyerId;

    /** 자동구매만 non-null. 수동구매·가격제안 주문은 NULL이며 유니크 제약에서 제외된다. */
    @Column(name = "agent_id")
    private Long agentId;

    @Column(nullable = false)
    private int price;

    @Column(nullable = false)
    private int quantity;

    @Column(name = "shipping_fee", nullable = false)
    private int shippingFee;

    /** 정산액과 환불액이 모두 이 값이다. 플랫폼 수수료는 0원이다. */
    @Column(name = "total_amount", nullable = false)
    private int totalAmount;

    /** 교집합에서 서버가 고른 실제 거래방식 하나. 조건이 아니라 결정이다. */
    @Column(name = "delivery_method", nullable = false, length = 20)
    private String deliveryMethod;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private OrderStatus status;

    @Version
    private int version;

    protected Order() {
    }

    /** 승인 확정 트랜잭션이 만드는 주문. 금액은 전부 결제 스냅샷에서 그대로 옮긴다. */
    public static Order paid(
            Long paymentId,
            Long listingId,
            Long buyerId,
            Long agentId,
            int price,
            int quantity,
            int shippingFee,
            int totalAmount,
            String deliveryMethod) {

        Order order = new Order();
        order.paymentId = paymentId;
        order.listingId = listingId;
        order.buyerId = buyerId;
        order.agentId = agentId;
        order.price = price;
        order.quantity = quantity;
        order.shippingFee = shippingFee;
        order.totalAmount = totalAmount;
        order.deliveryMethod = deliveryMethod;
        order.status = OrderStatus.PAID;
        return order;
    }

    /**
     * 판매자의 발송·전달 표시({@code ESCROW-STATE-001}).
     *
     * <p><b>이행 표시일 뿐 구매확정이 아니다.</b> {@code settlement}을 만들지 않고 정산도 하지
     * 않으며 {@code autoConfirmAt}도 바뀌지 않는다. 승인금은 계속 논리적 에스크로다.
     */
    public void markTicketSent() {
        this.status = OrderStatus.TICKET_SENT;
    }

    /**
     * 구매확정({@code ESCROW-STATE-002}).
     *
     * <p>일찍 확정해도 보호가 짧아지지 않는다 — 정산 <b>이체</b>는 공연 시작 +24시간 전에
     * 실행하지 않기 때문이다({@code ESCROW-STATE-009}). 주문 상태와 이체 시점은 별개다.
     */
    public void confirm() {
        this.status = OrderStatus.CONFIRMED;
    }

    /**
     * 판매자 취소가 시작한 환불 대기({@code ESCROW-STATE-005}).
     *
     * <p>{@code CANCELLED}로 바로 가지 않는 이유는 카드 취소가 아직 나가지 않았기 때문이다.
     * 취소가 확정되는 순간에야 {@code CANCELLED}가 된다({@code AP-ORDER-007}).
     */
    public void requestRefund() {
        this.status = OrderStatus.REFUND_PENDING;
    }

    /**
     * 분쟁 접수({@code ESCROW-STATE-006}).
     *
     * <p><b>자동확정과 정산을 함께 멈춘다.</b> {@code DISPUTED} 주문은 자동확정 후보에서
     * 빠지고 정산 이체도 실행되지 않는다.
     *
     * <p>{@code CONFIRMED}에서 접수된 경우 이미 만들어진 {@code settlement} 행은 <b>지우지
     * 않는다</b> — 판정이 {@code SELLER_WON}이면 그대로 다시 쓰이고, 지웠다가 다시 만들면
     * 그 사이 금액이나 계좌가 달라질 수 있다.
     */
    public void dispute() {
        this.status = OrderStatus.DISPUTED;
    }

    /**
     * 판매자 취소분의 환불이 확정됐다({@code ESCROW-FLOW-002}).
     *
     * <p><b>이체가 확정되기 전에는 종결로 표시하지 않는다.</b> {@code REFUND_PENDING}은 "환불
     * 하기로 했다"이고 {@code CANCELLED}는 "실제로 돌려줬다"다. 둘을 합치면 카드 취소가
     * 실패했는데 화면에는 환불 완료로 보이는 상태가 생긴다.
     */
    public void markCancelled() {
        this.status = OrderStatus.CANCELLED;
    }

    /** 분쟁 승소분의 환불이 확정됐다. 판매자 취소분과 종결 상태가 다르다({@code ESCROW-FLOW-002}). */
    public void markRefunded() {
        this.status = OrderStatus.REFUNDED;
    }

    public boolean isRefundPending() {
        return status == OrderStatus.REFUND_PENDING;
    }

    /** {@code PAID}에서만 발송 표시와 취소가 가능하다. */
    public boolean isPaid() {
        return status == OrderStatus.PAID;
    }

    /** 구매확정은 판매자가 티켓 전달을 기록한 뒤에만 가능하다. */
    public boolean isConfirmable() {
        return status == OrderStatus.TICKET_SENT;
    }

    /**
     * 자동확정은 {@code PAID}도 대상이다({@code ESCROW-STATE-003}) — 판매자가 전달 표시를
     * 빠뜨린 주문이 시한 뒤에도 확정되지 않으면 정산이 영영 생기지 않는다.
     */
    public boolean isAutoConfirmable() {
        return status == OrderStatus.PAID || status == OrderStatus.TICKET_SENT;
    }

    public Long getId() {
        return id;
    }

    public Long getPaymentId() {
        return paymentId;
    }

    public Long getListingId() {
        return listingId;
    }

    public Long getBuyerId() {
        return buyerId;
    }

    public Long getAgentId() {
        return agentId;
    }

    public int getPrice() {
        return price;
    }

    public int getQuantity() {
        return quantity;
    }

    public int getShippingFee() {
        return shippingFee;
    }

    public int getTotalAmount() {
        return totalAmount;
    }

    public String getDeliveryMethod() {
        return deliveryMethod;
    }

    public OrderStatus getStatus() {
        return status;
    }

    public int getVersion() {
        return version;
    }
}
