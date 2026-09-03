package com.getit.account;

import com.getit.common.error.ApiException;
import org.springframework.http.HttpStatus;

/**
 * 프로필 영역의 도메인 오류. 정본은 docs/api/account-api.md §4다.
 */
public final class ProfileErrors {

    private ProfileErrors() {
    }

    /**
     * 그런 회원이 없다.
     *
     * <p>공개 프로필 조회에는 401도 403도 없다 — 없는 회원만 404다(§4). 타인을 조회하는 것이
     * 정상 사용이므로 소유 조건 자체가 없다({@code ACC-PROF-004}).
     */
    public static ApiException userNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "회원을 찾을 수 없습니다.");
    }
}
