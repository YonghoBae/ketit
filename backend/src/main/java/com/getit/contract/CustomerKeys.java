package com.getit.contract;

/**
 * 토스페이먼츠에 보내는 사용자 식별자를 만든다.
 *
 * <p><b>채번 지점이 하나여야 한다.</b> 빌링키를 발급할 때 쓴 {@code customerKey}와 그 빌링키로
 * 승인할 때 쓰는 값이 <b>같아야</b> 토스가 승인한다 — 두 곳에서 따로 만들면 규칙이 갈라지는
 * 순간 모든 자동구매가 거절되고, 그 원인은 "카드 문제"처럼 보인다.
 *
 * <p>카드와 무관한 우리 쪽 값이다. 카드번호나 개인정보를 넣지 않는다.
 */
public final class CustomerKeys {

    private static final String PREFIX = "getit-user-";

    private CustomerKeys() {
    }

    public static String of(Long userId) {
        return PREFIX + userId;
    }
}
