package com.getit.common.security;

/**
 * 역할. docs/api/trade-api.md §1.1이 정본이며 두 개가 전부다.
 *
 * <p>{@code USER}는 자기 소유 리소스만 접근하고, {@code ADMIN}은 대사(reconciliation)와
 * 분쟁 판정 엔드포인트에 접근한다. 역할이 부족한 접근도 403이다 — 401이 아니고 404도 아니다.
 */
public enum Role {
    USER,
    ADMIN;

    /** Spring Security 권한 문자열. */
    public String authority() {
        return "ROLE_" + name();
    }
}
