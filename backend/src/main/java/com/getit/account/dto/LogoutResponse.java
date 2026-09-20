package com.getit.account.dto;

/**
 * 로그아웃 응답. 폐기할 세션이 없었어도 같은 본문·같은 200이다({@code ACC-AUTH-007} 자연 멱등).
 */
public record LogoutResponse(boolean loggedOut) {

    public static LogoutResponse done() {
        return new LogoutResponse(true);
    }
}
