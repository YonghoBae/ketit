package com.getit.contract;

/**
 * 판매자 제재. <b>구현은 BE-1(계정), 호출은 BE-2(분쟁 판정)다.</b>
 *
 * <p>{@code user} 테이블은 BE-1만 쓴다. BE-2는 "위반이 확정됐다"는 사실만 알리고
 * 정지 기간 계산과 {@code seller_status} 갱신은 여기서 한다.
 */
public interface SellerSanctionService {

    /**
     * 확정된 위반을 기록하고 제재를 적용한다.
     *
     * <p>{@code seller_violation} 행을 만들고 누적 횟수({@code sequence_no})에 따라
     * {@code user.seller_status}와 {@code sell_suspended_until}을 갱신한다 —
     * <b>1회 7일, 2회 30일, 3회 이상 영구 정지</b>다.
     *
     * <p>한 분쟁이 제재를 두 번 만들지 못한다. {@code ux_seller_violation_dispute}가 강제한다.
     *
     * <p>벌금·보증금·잔액 차감은 없고 {@code user.review_score}를 이 기록으로 직접 깎지도
     * 않는다({@code AP-ORDER-006}).
     *
     * <p><b>호출자의 판정 트랜잭션 안에서 실행된다.</b>
     *
     * @param sellerId  제재 대상 판매자
     * @param disputeId 근거 분쟁
     * @param type      위반 종류. 지금은 {@code FALSE_ADJACENCY} 하나뿐이다
     */
    void recordViolation(Long sellerId, Long disputeId, String type);
}
