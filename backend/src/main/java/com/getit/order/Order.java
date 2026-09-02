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
