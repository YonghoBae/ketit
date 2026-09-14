package com.getit.contract;

/**
 * 카드 승인·취소. <b>구현은 BE-1(결제), 호출은 BE-2(매칭·구매·환불)다.</b>
 *
 * <p>토스페이먼츠 경계다. BE-2는 토스 API를 직접 부르지 않는다 — 제공자 계약이 바뀌면
 * 고칠 곳이 한 군데여야 한다.
 *
 * <h2>호출자가 지켜야 할 것</h2>
 * <ul>
 *   <li><b>DB 트랜잭션 밖에서 부른다.</b> 잠금 구간 안에서 외부 호출을 하지 않는다
 *       (backend-spring-convention.md §5.2·§6).</li>
 *   <li><b>{@code providerIdempotencyKey}를 먼저 커밋하고 부른다.</b> 재시도는 항상 같은 값을
 *       재사용한다. 토스가 원 응답을 재생하므로 두 번째 승인이 발생하지 않는다(§1.7 (1)).</li>
 *   <li><b>{@link ProviderOutcome#UNKNOWN}에 원 호출을 재전송하지 않는다.</b> 같은 키로 재시도하거나
 *       조회로 확인하고, 그래도 판별이 안 되면 {@code REVIEW_REQUIRED}로 넘긴다.</li>
 * </ul>
 *
 * <p>이 경계는 {@code financial_operation} 마커를 쓰지 않는다. 그건 SSAFY 금융망 쪽 이야기다.
 *
 * <h2>상점이 둘이다</h2>
 * 토스는 연동 방식별로 상점이 갈리고 <b>한 키로 두 경로를 다 쓸 수 없다.</b>
 * {@link #approve}는 언제나 빌링 상점, {@link #confirm}은 언제나 위젯 상점이므로 인자가 없다.
 * {@link #cancel}과 {@link #lookupByOrderId}만 <b>원 결제가 어느 상점에서 났는지</b>
 * 알아야 하므로 {@link Merchant}를 받는다 — 다른 상점에서 취소를 부르면 그 결제가 없다.
 */
public interface CardPaymentGateway {

    /**
     * 어느 토스 상점으로 부르는가.
     *
     * <p><b>DB 컬럼이 없다.</b> 자동구매 결제는 {@code payment.agent_id}가 있고 수동·제안 결제는
     * 없다는 기존 구조가 그대로 판별자다({@code TRACE-AP-PAY-010}).
     */
    enum Merchant {

        /** API 개별 연동 키({@code test_sk_}). 빌링키로 승인한 결제 — 자동구매와 등록 카드 결제. */
        BILLING,

        /** 주문서형·결제창형 키({@code test_gsk_}). 그 자리에서 카드를 입력한 결제. */
        WIDGET;

        /**
         * 결제수단이 상점을 정한다.
         *
         * <p><b>{@code agent_id}가 아니다.</b> 등록해 둔 카드를 지목한 <b>수동</b>구매는
         * {@code agent_id}가 없는데도 빌링키로 {@link #approve}를 타므로 빌링 상점에서 난다
         * ({@code AP-PAY-010}, S15P21B105-122). {@code agent_id}로 가르면 그 결제의 환불이
         * 위젯 상점을 찾아가 "그런 결제 없음"으로 실패한다 — 실측으로 걸렸다.
         *
         * <p>{@code payment_method_id}가 있다는 것은 곧 빌링키로 승인했다는 뜻이고
         * ({@code TRACE-AP-PAY-010}), 없다는 것은 위젯이 그 자리에서 받았다는 뜻이다.
         *
         * @param paymentMethodId {@code payment.payment_method_id}
         */
        public static Merchant of(Long paymentMethodId) {
            return paymentMethodId == null ? WIDGET : BILLING;
        }
    }

    /**
     * 빌링키로 카드를 승인한다({@code POST /v1/billing/{billingKey}}).
     *
     * <p><b>자동구매 전용이 아니다.</b> 수동구매·가격제안 결제도 구매자가 등록해 둔 결제수단을
     * 지목하면 이 경로로 온다. 승인 이후는 세 경로가 같은 {@code payment}·{@code order}
     * 흐름으로 합류한다({@code ESCROW-FLOW-001}, {@code AP-PAY-010}).
     *
     * @param providerIdempotencyKey GETIT이 채번해 커밋해 둔 멱등키. 재시도마다 같은 값
     * @param providerOrderId        GETIT이 채번한 주문 식별자. 조회 시 이 값으로 찾는다
     * @param billingKey             {@code payment_method.billing_key}
     * @param customerKey            빌링키를 발급할 때 쓴 것과 <b>같은</b> 사용자 식별자.
     *                               토스가 빌링키와 고객을 함께 검증하므로 값이 다르면 거절된다.
     *                               {@link CustomerKeys#of}가 유일한 채번 지점이다
     * @param amount                 승인 금액(원). 포인트를 뺀 실제 청구액이다
     * @return 승인 결과
     */
    CardApproval approve(
            String providerIdempotencyKey, String providerOrderId, String billingKey,
            String customerKey, int amount);

    /**
     * 승인을 전액 취소한다. 부분 취소는 없다.
     *
     * <p>원 결제의 {@code paymentKey}만 있으면 되고 카드 원문은 필요 없다.
     * <b>환불은 계좌 이체가 아니라 카드 취소다</b> — 문서 어디든 환불이 "계좌 이체"로 등장하면
     * 그건 결함이다.
     *
     * @param providerIdempotencyKey 취소 호출의 멱등키
     * @param providerPaymentKey     원 결제의 {@code payment.provider_payment_key}
     * @param merchant               <b>원 결제를 만든</b> 상점. 승인한 상점에서만 취소된다
     * @return 취소 결과
     */
    /**
     * 결제위젯이 발급한 {@code paymentKey}로 승인을 확정한다
     * ({@code POST /v1/payments/confirm}). <b>위젯 경로만 쓴다</b> — 수동구매·가격제안 결제
     * 중 등록해 둔 결제수단이 없어 그 자리에서 카드를 입력한 경우다. 등록 카드를 지목한
     * 결제는 {@link #approve}로 간다.
     *
     * <p>{@link #approve}와 다른 점은 <b>카드 정보를 서버가 갖지 않는다</b>는 것이다.
     * 카드 입력은 프론트 위젯이 전담하고 서버는 그 결과 키만 받는다. 승인 이후는 세 경로가
     * 같은 {@code payment}·{@code order} 흐름으로 합류한다({@code AP-PAY-010}).
     *
     * @param providerOrderId GETIT이 선점 트랜잭션에서 채번한 {@code payment.provider_order_id}
     * @param amount          실제 카드 청구액. 포인트를 뺀 뒤의 금액이다
     */
    CardApproval confirm(
            String providerIdempotencyKey, String paymentKey, String providerOrderId, int amount);

    CardCancellation cancel(
            String providerIdempotencyKey, String providerPaymentKey, Merchant merchant);

    /**
     * 주문 식별자로 결제 상태를 조회한다({@code GET /v1/payments/orders/{orderId}}).
     *
     * <p>유실 복구의 <b>2차</b> 수단이다. 1차는 같은 {@code Idempotency-Key}로 승인을 재시도해
     * 원 응답을 재생받는 것이고({@code AP-PAY-006}), 그것으로도 판별이 안 될 때만 여기 온다.
     *
     * <p>조회 전용이므로 <b>반복해도 결제를 만들지 않는다.</b> 그래서 멱등키를 받지 않는다.
     * 그래도 판별이 안 되면 {@link ProviderOutcome#UNKNOWN}을 돌려주고, 호출자는 즉시
     * {@code REVIEW_REQUIRED}로 넘긴다 — 폴링 일정은 없다({@code AP-PAY-007}).
     *
     * @param merchant <b>원 결제를 만든</b> 상점. 다른 상점에서 찾으면 없는 주문으로 나온다
     */
    CardApproval lookupByOrderId(String providerOrderId, Merchant merchant);

    /**
     * 승인 결과.
     *
     * @param outcome            판정. {@code UNKNOWN}이면 재전송 금지
     * @param providerPaymentKey 성공 시 토스가 준 {@code paymentKey}. 이 값이 나중에 취소 대상
     *                           식별자가 된다. 성공이 아니면 {@code null}
     */
    record CardApproval(ProviderOutcome outcome, String providerPaymentKey) {
    }

    /**
     * 취소 결과.
     *
     * @param outcome           판정
     * @param providerCancelKey 성공 시 {@code cancels[].transactionKey}. 아니면 {@code null}
     */
    record CardCancellation(ProviderOutcome outcome, String providerCancelKey) {
    }
}
