package com.getit.account;

import com.getit.common.error.ApiException;
import org.springframework.http.HttpStatus;

/**
 * 연결계좌의 도메인 오류. 정본은 docs/api/trade-api.md §2다. 문자열과 상태코드를 바꾸지 않는다.
 */
public final class LinkedAccountErrors {

    private LinkedAccountErrors() {
    }

    /** 어느 사용자에게도 없는 계좌. 타인 소유는 404가 아니라 403이다(escrow §1.2 (c)). */
    public static ApiException notFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "LINKED_ACCOUNT_NOT_FOUND",
                "연결계좌를 찾을 수 없습니다.");
    }

    /** 같은 사용자·같은 계좌번호({@code ux_linked_account_user_no}). */
    public static ApiException duplicate() {
        return ApiException.of(HttpStatus.CONFLICT, "LINKED_ACCOUNT_DUPLICATE",
                "이미 연결한 계좌입니다.");
    }

    /** 이미 인증된 계좌의 재검증. 인증은 한 번뿐이고 되돌리는 경로가 없다. */
    public static ApiException alreadyVerified() {
        return ApiException.of(HttpStatus.CONFLICT, "LINKED_ACCOUNT_ALREADY_VERIFIED",
                "이미 인증된 계좌입니다.");
    }

    /** 인증 개시 기록이 없다(제공자 {@code A1086}). 1원 송금이 도달하지 않았다는 뜻이다. */
    public static ApiException authNotIssued() {
        return ApiException.of(HttpStatus.CONFLICT, "ACCOUNT_AUTH_NOT_ISSUED",
                "인증 요청 기록이 없습니다. 계좌를 다시 연결해 주세요.");
    }

    /** 인증코드 만료(제공자 {@code A1087}). 계좌를 다시 연결해 인증을 재개시한다. */
    public static ApiException authExpired() {
        return ApiException.of(HttpStatus.CONFLICT, "ACCOUNT_AUTH_EXPIRED",
                "인증 시간이 지났습니다. 계좌를 다시 연결해 주세요.");
    }

    /** 인증코드 불일치(제공자 {@code A1088}). 이전에 인증된 계좌는 그대로 유효하다. */
    public static ApiException authCodeMismatch() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "AUTH_CODE_MISMATCH",
                "인증 코드가 올바르지 않습니다.");
    }

    /** 제공자가 계좌를 명확히 거절했다(없는 계좌 등). 1원 송금은 나가지 않는다. */
    public static ApiException notVerifiable() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "ACCOUNT_NOT_VERIFIABLE",
                "인증할 수 없는 계좌입니다. 계좌번호를 확인해 주세요.");
    }

    /**
     * 시도 제한 초과({@code ACC-BANK-003}).
     *
     * <p>4자리 코드에 대한 무차별 대입과 반복 송금 남용을 막는 신뢰 경계다. <b>폐기된 뒤에는
     * 정답을 넣어도 통과하지 않는다.</b>
     */
    public static ApiException rateLimited() {
        return ApiException.of(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED",
                "인증 시도가 너무 많습니다. 계좌를 다시 연결해 주세요.");
    }

    /**
     * 제공자 결과 미확정. <b>재송금하지 않는다</b> — 마커가 {@code UNKNOWN}으로 남고
     * 관리자 대사({@code S15P21B105-42})가 해소한다.
     */
    public static ApiException providerResultUnknown() {
        return ApiException.of(HttpStatus.SERVICE_UNAVAILABLE, "PROVIDER_RESULT_UNKNOWN",
                "인증 결과를 확인하지 못했습니다. 잠시 후 다시 확인해 주세요.");
    }
}
