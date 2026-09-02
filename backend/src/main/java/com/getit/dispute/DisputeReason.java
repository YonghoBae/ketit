package com.getit.dispute;

/**
 * 분쟁 사유. ERD §3.2의 고정 값 여섯이며 자유 입력이 아니다.
 *
 * <p>고정한 이유는 판정 기준이 사유마다 다르기 때문이다. 특히 {@link #FALSE_ADJACENCY}만
 * 접수 시점에 추가 검증을 받고, 그 사유로 {@code BUYER_WON}이 나올 때만 판매자 제재가
 * 걸린다({@code AP-ORDER-006}).
 */
public enum DisputeReason {

    TICKET_NOT_DELIVERED,

    TICKET_INFO_MISMATCH,

    /** 허위 연석. 지정석 2매 이상이고 판매자가 연석을 표기한 매물에서만 성립한다. */
    FALSE_ADJACENCY,

    UNUSABLE_OR_DUPLICATE_TICKET,

    FALSE_FACE_VALUE,

    OTHER;

    public boolean isSanctionable() {
        return this == FALSE_ADJACENCY;
    }
}
