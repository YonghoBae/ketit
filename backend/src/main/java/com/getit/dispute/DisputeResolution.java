package com.getit.dispute;

/**
 * 판정 결과. 둘뿐이며 부분환불·조정 같은 제3의 판정은 존재하지 않는다.
 *
 * <p>이름에 승소·패소를 쓰지 않는다({@code ESCROW-STATE-007}). 응답 어디에도 그 표현을
 * 쓰지 않기로 한 결정이라, 어휘 자체를 그렇게 두지 않으면 어딘가에서 새어 나온다.
 */
public enum DisputeResolution {

    /** 환불 승인. 주문은 {@code REFUND_PENDING}, {@code refund REQUESTED}가 된다. */
    BUYER_WON,

    /** 환불 거절. 주문은 {@code CONFIRMED}, {@code settlement REQUESTED}가 된다. */
    SELLER_WON
}
