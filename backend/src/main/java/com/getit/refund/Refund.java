package com.getit.refund;

import com.getit.common.jpa.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 환불. 스키마 정본은 docs/erd/getit-erd.md, 전이 정본은 §5.6이다.
 *
 * <p><b>환불은 카드 결제 취소다.</b> 원 결제의 {@code provider_payment_key} 하나만 있으면 되고
 * 구매자의 인증 계좌는 필요 없다({@code AP-PAY-011}). 예전엔 계좌 이체로 설계했었는데 그건
 * SSAFY 카드 취소 API의 제약 때문이었고, 토스페이먼츠에는 그 제약이 없다.
 *
 * <p>부분 환불이 없다. {@code amount}는 배송비를 포함한 결제 전액이며, 토스 호출에서는
 * {@code cancelAmount}를 아예 생략해 전액 취소로 보낸다.
 *
 * <p>이 행은 {@code S15P21B105-46}(판매자 취소)이 만들고, 실제 취소 호출과 결과 확정은
 * {@code S15P21B105-49}가 한다.
 */
@Entity
@Table(name = "refund")
public class Refund extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** 승인 보상 환불만 {@code null}이다 — 그 경우엔 주문이 애초에 만들어지지 않았다. */
    @Column(name = "order_id")
    private Long orderId;

    @Column(name = "payment_id", nullable = false)
    private Long paymentId;

    @Column(nullable = false)
    private int amount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private RefundCause cause;

    /**
     * 취소 호출의 {@code Idempotency-Key}. 행을 만들 때 함께 커밋한다.
     *
     * <p>재시도는 이 값을 그대로 재사용한다 — 새로 채번하면 두 번째 취소가 실제로 나간다.
     */
    @Column(name = "provider_idempotency_key", length = 80)
    private String providerIdempotencyKey;

    /** 토스 취소 응답의 {@code cancels[].transactionKey}. */
    @Column(name = "provider_cancel_key", length = 200)
    private String providerCancelKey;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private RefundStatus status;

    protected Refund() {
    }

    /** 판매자 취소·분쟁 승소가 만드는 환불 요청. 멱등키를 같은 트랜잭션에서 커밋한다. */
    public static Refund requested(
            Long orderId, Long paymentId, int amount, RefundCause cause, String providerIdempotencyKey) {

        Refund refund = new Refund();
        refund.orderId = orderId;
        refund.paymentId = paymentId;
        refund.amount = amount;
        refund.cause = cause;
        refund.providerIdempotencyKey = providerIdempotencyKey;
        refund.status = RefundStatus.REQUESTED;
        return refund;
    }

    public void succeed(String providerCancelKey) {
        this.providerCancelKey = providerCancelKey;
        this.status = RefundStatus.SUCCEEDED;
    }

    public void fail() {
        this.status = RefundStatus.FAILED;
    }

    public void markUnknown() {
        this.status = RefundStatus.UNKNOWN;
    }

    public void requireReview() {
        this.status = RefundStatus.REVIEW_REQUIRED;
    }

    /** 이미 있으면 <b>절대 덮어쓰지 않는다.</b> 새로 채번하면 두 번째 취소가 실제로 나간다. */
    public void markIdempotencyKey(String key) {
        if (providerIdempotencyKey == null) {
            providerIdempotencyKey = key;
        }
    }

    public Long getId() {
        return id;
    }

    public Long getOrderId() {
        return orderId;
    }

    public Long getPaymentId() {
        return paymentId;
    }

    public int getAmount() {
        return amount;
    }

    public RefundCause getCause() {
        return cause;
    }

    public String getProviderIdempotencyKey() {
        return providerIdempotencyKey;
    }

    public String getProviderCancelKey() {
        return providerCancelKey;
    }

    public RefundStatus getStatus() {
        return status;
    }
}
