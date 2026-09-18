package com.getit.account;

import com.getit.common.error.ApiException;
import org.springframework.http.HttpStatus;

/**
 * 휴대전화 인증의 도메인 오류. 정본은 docs/api/account-api.md §3이다.
 */
public final class PhoneErrors {

    private PhoneErrors() {
    }

    /** 그런 인증 요청이 없다. 타인 소유는 404가 아니라 403이다(escrow §1.2 (c)). */
    public static ApiException verificationNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "PHONE_VERIFICATION_NOT_FOUND",
                "인증 요청을 찾을 수 없습니다.");
    }

    /** 다른 계정이 이미 인증을 마친 번호. 어떤 상태도 바꾸지 않는다({@code ACC-PHONE-003}). */
    public static ApiException phoneNumberTaken() {
        return ApiException.of(HttpStatus.CONFLICT, "PHONE_NUMBER_TAKEN",
                "이미 다른 계정에서 인증된 번호입니다.");
    }

    /** 유효 시간 경과. 새 코드를 요청해야 한다. */
    public static ApiException codeExpired() {
        return ApiException.of(HttpStatus.CONFLICT, "PHONE_CODE_EXPIRED",
                "인증 시간이 지났습니다. 새 코드를 요청해 주세요.");
    }

    /**
     * 이미 소진된 코드. 가입·재설정·번호 교체 완료와 새 발급으로 밀려난 경우가 모두 여기다.
     */
    public static ApiException codeDiscarded() {
        return ApiException.of(HttpStatus.CONFLICT, "PHONE_CODE_DISCARDED",
                "사용할 수 없는 인증 코드입니다. 새 코드를 요청해 주세요.");
    }

    /**
     * 발급 요청이 너무 잦다(account-api.md §3의 {@code RATE_LIMITED}).
     *
     * <p>새 발급이 같은 번호·같은 목적의 이전 코드를 밀어내므로, 반복 호출은 남의 번호를
     * 인증 불가 상태로 묶어 두는 수단이 된다. 로그인 전 경로라 회원이 아니라 번호로 센다.
     */
    public static ApiException tooManyRequests(java.time.Duration retryAfter) {
        return ApiException.of(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED",
                "인증 요청이 너무 잦습니다. %d초 후 다시 시도해 주세요.".formatted(retryAfter.toSeconds()));
    }

    /** 아직 소유가 확인되지 않은 인증 건으로 가입·재설정을 시도했다. */
    public static ApiException notVerified() {
        return ApiException.of(HttpStatus.CONFLICT, "PHONE_NOT_VERIFIED",
                "휴대전화 인증이 완료되지 않았습니다.");
    }

    /** 인증 건당 확인 호출 상한 초과. 제공자 호출 예산을 서버가 지킨다. */
    public static ApiException tooManyChecks() {
        return ApiException.of(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED",
                "확인 요청이 너무 잦습니다. 새 코드를 요청해 주세요.");
    }

    /**
     * 제공자 연결·응답 실패. 회원이 할 수 있는 일이 없으므로 429가 아니라 503이다.
     *
     * <p>키·구독 문제(401·403·404)도 여기로 온다 — 설정 결함이며 사용자 잘못이 아니다.
     */
    public static ApiException providerUnavailable() {
        return ApiException.of(HttpStatus.SERVICE_UNAVAILABLE, "PROVIDER_UNAVAILABLE",
                "인증 서비스와 통신할 수 없습니다. 잠시 후 다시 시도해 주세요.");
    }

    /** 제공자의 속도 제한(10초당 100회) 또는 월 호출 한도 초과. 그대로 전달한다. */
    public static ApiException providerRateLimited() {
        return ApiException.of(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED",
                "인증 요청이 몰리고 있습니다. 잠시 후 다시 시도해 주세요.");
    }
}
