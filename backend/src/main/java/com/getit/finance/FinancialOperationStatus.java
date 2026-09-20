package com.getit.finance;

/**
 * SSAFY 금융망 작업 상태. 정본은 automatic-purchase-requirements.md §3이며 <b>동결</b>이다.
 *
 * <p>{@code PREPARED}와 {@code STARTED}를 나눈 것이 이 어휘의 전부다. 요청을 보내기 <b>전</b>에
 * {@code PREPARED}로 커밋하고, 보내는 순간 {@code STARTED}로 옮긴다. 응답을 잃었을 때
 * "보냈는지"를 아는 방법이 그 마커뿐이다 — 토스 경계에는 이 구분이 없다(멱등키가 대신한다).
 */
public enum FinancialOperationStatus {

    /** 마커만 커밋했다. 아직 아무것도 보내지 않았으므로 이 상태에서만 mutation을 발행한다. */
    PREPARED,

    /** 발행했다. <b>이 상태 이후에는 원 요청을 절대 재전송하지 않는다.</b> */
    STARTED,

    UNKNOWN,

    SUCCEEDED,

    FAILED,

    REVIEW_REQUIRED
}
