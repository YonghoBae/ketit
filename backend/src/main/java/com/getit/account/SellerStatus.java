package com.getit.account;

/**
 * 판매 자격 상태. 어휘의 정본은
 * docs/requirements/automatic-purchase-requirements.md §3이고 전이는 ERD §5.9다.
 *
 * <p>세 값이 전부다. 새 값을 만들지 않는다 — 필요해 보이면 대개 설계가 틀린 것이다.
 * 제재의 발생 조건과 기간 산정은 {@code AP-ORDER-006}이 정본이며 이 enum은 결과만 표현한다.
 */
public enum SellerStatus {

    /** 정상. {@code sell_suspended_until}은 NULL이다({@code ACC-SANCT-001}). */
    ACTIVE,

    /** 임시 정지. 이 상태에서만 {@code sell_suspended_until}이 non-null이다. */
    TEMPORARILY_SUSPENDED,

    /** 영구 정지. 만료 스케줄러가 되돌리지 않는다({@code ACC-SANCT-006}). */
    PERMANENTLY_SUSPENDED
}
