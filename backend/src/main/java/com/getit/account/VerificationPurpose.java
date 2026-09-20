package com.getit.account;

/**
 * 휴대전화 인증의 목적. 허용값의 정본은 docs/erd/getit-erd.md §3.20 {@code purpose} 행이다.
 *
 * <p>세 목적이 같은 테이블과 같은 두 엔드포인트를 공유한다. 갈리는 것은 누구를 위해
 * 발급하는가({@code user_id}를 채우는지)와 성립한 뒤 무엇을 하는가뿐이다.
 */
public enum VerificationPurpose {

    /** 가입 전. {@code user_id}가 없다. 성립하면 회원가입 요청이 이 건을 소진한다. */
    SIGNUP,

    /** 로그인한 회원의 번호 교체. {@code user_id}가 있고, 성립하는 즉시 회원 정보가 바뀐다. */
    CHANGE,

    /** 비밀번호 찾기. {@code user_id}가 없다. 성립하면 재설정 요청이 이 건을 소진한다(S15P21B105-119). */
    PASSWORD_RESET
}
