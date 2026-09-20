package com.getit.payment;

import java.util.UUID;

/**
 * 제공자에게 넘길 식별자를 채번한다.
 *
 * <p>{@code providerOrderId}는 토스페이먼츠가 만들어 주지 않고 GETIT이 미리 정해 넘긴다
 * (docs/integrations/toss-payments-contract.md). 유실 복구의 2차 수단인
 * {@code GET /v1/payments/orders/{orderId}} 조회 키이기도 하므로 <b>영구히 유일</b>해야 한다.
 *
 * <p>{@code providerIdempotencyKey}는 승인 발행 직전에 커밋하는 값이며, 재시도·재시작에서
 * <b>같은 값을 재사용</b>한다. 새로 채번하면 제공자의 멱등 보장이 끊겨 두 번째 승인이 실제로
 * 일어난다 — 이 클래스가 값을 만드는 곳은 여기 한 곳뿐이고, 재시도 경로는 절대 부르지 않는다.
 */
public final class ProviderOrderIds {

    private static final String ORDER_PREFIX = "getit-";
    private static final String IDEMPOTENCY_PREFIX = "getit-pay-";

    private ProviderOrderIds() {
    }

    /** {@code payment.provider_order_id}(VARCHAR(64))에 들어갈 값. */
    public static String next() {
        return ORDER_PREFIX + UUID.randomUUID();
    }

    /** {@code payment.provider_idempotency_key}(VARCHAR(80))에 들어갈 값. */
    public static String nextIdempotencyKey() {
        return IDEMPOTENCY_PREFIX + UUID.randomUUID();
    }
}
