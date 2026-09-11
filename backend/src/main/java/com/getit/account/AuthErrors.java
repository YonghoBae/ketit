package com.getit.account;

import com.getit.common.error.ApiException;
import org.springframework.http.HttpStatus;

/**
 * 인증 영역의 도메인 오류. 정본은 docs/api/account-api.md §2다.
 *
 * <p>공통 {@code ErrorCode} enum에 넣지 않는다 — 영역마다 자기 코드를 거기 밀어넣으면
 * 그 파일이 상시 머지 충돌 지점이 된다.
 */
public final class AuthErrors {

    private AuthErrors() {
    }

    /** 이미 사용 중인 이메일({@code ux_user_email}). {@code user}를 만들지 않는다. */
    public static ApiException emailDuplicate() {
        return ApiException.of(HttpStatus.CONFLICT, "EMAIL_DUPLICATE", "이미 사용 중인 이메일입니다.");
    }

    /** 이미 사용 중인 닉네임({@code ux_user_nickname}). */
    public static ApiException nicknameDuplicate() {
        return ApiException.of(HttpStatus.CONFLICT, "NICKNAME_DUPLICATE", "이미 사용 중인 닉네임입니다.");
    }

    /**
     * 로그인 실패. <b>존재하지 않는 이메일과 틀린 비밀번호가 같은 응답이어야 한다</b>
     * ({@code ACC-AUTH-003}) — 그래서 이유를 나누는 변형을 만들지 않는다. 계정 열거 방지다.
     */
    public static ApiException authenticationFailed() {
        return ApiException.of(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_FAILED",
                "이메일 또는 비밀번호가 올바르지 않습니다.");
    }

    /** 그런 세션이 없다. 형식이 맞지 않는 값도 여기다(account-api.md §2 refresh). */
    public static ApiException refreshTokenNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "REFRESH_TOKEN_NOT_FOUND",
                "다시 로그인해 주세요.");
    }

    /** 발급 후 14일 경과. 새 토큰을 발급하지 않는다. */
    public static ApiException refreshTokenExpired() {
        return ApiException.of(HttpStatus.CONFLICT, "REFRESH_TOKEN_EXPIRED", "다시 로그인해 주세요.");
    }

    /**
     * 이미 회전·로그아웃으로 폐기됨. 재사용 시도가 여기로 온다.
     *
     * <p>탈취 탐지로 그 사용자의 다른 세션까지 연쇄 폐기하지는 않는다 — 6주 데모 범위 밖이고
     * {@code ACC-AUTH-006}이 명시적으로 만들지 않기로 한 것이다.
     */
    public static ApiException refreshTokenRevoked() {
        return ApiException.of(HttpStatus.CONFLICT, "REFRESH_TOKEN_REVOKED", "다시 로그인해 주세요.");
    }

    /**
     * 그 번호로 가입한 계정이 없다.
     *
     * <p><b>계정 열거가 아니다.</b> 이 응답은 그 번호의 소유를 이미 증명한 사람에게만
     * 도달하며, 자기 번호로 가입했는지 여부는 본인이 알 자격이 있는 사실이다.
     */
    public static ApiException accountNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND",
                "이 번호로 가입한 계정이 없습니다.");
    }
}
