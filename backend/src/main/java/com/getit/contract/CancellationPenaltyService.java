package com.getit.contract;

/**
 * 판매자 취소 페널티 청구. <b>구현은 BE-1(결제), 호출은 BE-2(주문 취소)다.</b>
 *
 * <p>판매자가 팔린 매물을 취소하면 주문 금액의 10%를 그 판매자의 카드로 청구하고,
 * 같은 금액을 구매자에게 포인트로 적립한다({@code ESCROW-PT-001~003}).
 *
 * <p>청구 대상 빌링키는 {@code payment_method}에서 그 판매자의 {@code ACTIVE} 행을 그대로 쓴다 —
 * 페널티 전용 결제수단을 따로 두지 않는다. 그래서 <b>매물 등록의 전제조건이 인증 계좌뿐 아니라
 * 등록된 카드이기도 하다</b>(ERD §3.28).
 */
public interface CancellationPenaltyService {

    /**
     * 페널티를 청구한다.
     *
     * <p><b>청구 실패가 환불 실행을 막지 않는다.</b> 구매자에게 돈을 돌려주는 일이 우선이고,
     * 페널티는 실패해도 복구 서비스가 이어서 재시도한다({@code ESCROW-PT-002}).
     * 그래서 호출자는 이 메서드의 실패를 삼키고 환불을 계속 진행한다.
     *
     * <p>주문당 정확히 하나이며 {@code ux_cancellation_penalty_order}가 강제한다.
     * 유실 복구는 결제와 같다 — {@code provider_idempotency_key} 재시도가 1차 수단이고
     * {@code financial_operation}을 쓰지 않는다.
     *
     * @param orderId  취소된 주문
     * @param sellerId 청구 대상 판매자
     * @param amount   {@code floor(order.total_amount * 0.1)}
     * @return 만들어진 {@code cancellation_penalty.id}. 이 값이 구매자 포인트 적립의 근거가 된다
     */
    Long charge(Long orderId, Long sellerId, int amount);
}
