package com.getit.account;

import com.getit.common.error.ApiException;
import com.getit.common.error.FieldErrorItem;
import java.util.List;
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

    /** 발급 후 3분 경과. 새 코드를 요청해야 한다. */
    public static ApiException codeExpired() {
        return ApiException.of(HttpStatus.CONFLICT, "PHONE_CODE_EXPIRED",
                "인증 시간이 지났습니다. 새 코드를 요청해 주세요.");
    }

    /**
     * 이미 소진된 코드. 검증 성공·5회 실패로 폐기·새 요청으로 교체가 모두 여기다.
     *
     * <p><b>5회 실패한 코드는 정답을 넣어도 통과하지 않는다</b>({@code ACC-PHONE-002}).
     */
    public static ApiException codeDiscarded() {
        return ApiException.of(HttpStatus.CONFLICT, "PHONE_CODE_DISCARDED",
                "사용할 수 없는 인증 코드입니다. 새 코드를 요청해 주세요.");
    }

    /**
     * 발송 요청이 너무 잦다(account-api.md §3의 {@code RATE_LIMITED}).
     *
     * <p>인증코드 발송은 건당 비용이 나가는 외부 호출이고, 새 요청이 이전 코드를 폐기하므로
     * 반복 호출은 계정을 인증 불가 상태로 묶어 두는 수단이 되기도 한다. 두 이유로 신뢰
     * 경계이며 생략하지 않는다.
     */
    public static ApiException tooManyRequests(java.time.Duration retryAfter) {
        return ApiException.of(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED",
                "인증 요청이 너무 잦습니다. %d초 후 다시 시도해 주세요.".formatted(retryAfter.toSeconds()));
    }

    /** 코드 불일치. 이 응답을 내기 전에 시도 횟수가 이미 커밋되어 있어야 한다. */
    public static ApiException codeMismatch() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "PHONE_CODE_MISMATCH",
                "인증 코드가 올바르지 않습니다.");
    }

    /**
     * 코드 형식 위반(숫자 6자 아님).
     *
     * <p>DTO의 Bean Validation으로 잡지 않는다 — §3은 형식 위반도 시도 횟수를 1 올린다고
     * 규정하고, 컨트롤러 진입 전에 걸리면 그 증가가 일어나지 않는다.
     */
    public static ApiException codeMalformed() {
        return ApiException.validation(
                List.of(new FieldErrorItem("code", "PATTERN", "인증 코드는 숫자 6자리입니다.")));
    }
}
