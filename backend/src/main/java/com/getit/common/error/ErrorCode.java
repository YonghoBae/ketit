package com.getit.common.error;

import org.springframework.http.HttpStatus;

/**
 * 공통 오류코드. 정본은 docs/api/trade-api.md §1.12이며 상태코드 규율은
 * docs/requirements/escrow-order-requirements.md §1.2다.
 *
 * <p>영역별 도메인 오류코드는 각 영역 패키지에서 {@link ApiException}에 직접 문자열로 싣는다.
 * 이 enum은 모든 영역이 공유하는 코드만 담는다.
 */
public enum ErrorCode {

    /** 본문·파라미터 형식 오류. 스키마에 없는 필드가 실린 경우도 여기다(§1.2 (a)). */
    MALFORMED_REQUEST(HttpStatus.BAD_REQUEST, "요청 형식을 확인해 주세요."),
    /** 필수 Idempotency-Key 누락. */
    IDEMPOTENCY_KEY_REQUIRED(HttpStatus.BAD_REQUEST, "요청 식별자가 필요합니다."),
    /** 필수 version 누락. */
    VERSION_REQUIRED(HttpStatus.BAD_REQUEST, "버전 정보가 필요합니다."),

    UNAUTHENTICATED(HttpStatus.UNAUTHORIZED, "로그인이 필요합니다."),
    /** 역할 불일치와 소유 조건 불일치 모두 403이다. 존재를 은닉하는 404로 바꾸지 않는다(§1.2 (c)). */
    FORBIDDEN(HttpStatus.FORBIDDEN, "권한이 없습니다."),
    /** 누구에게도 존재하지 않는 리소스와 아예 없는 기능에만 쓴다(§1.2 (d)). */
    NOT_FOUND(HttpStatus.NOT_FOUND, "요청한 대상을 찾을 수 없습니다."),

    UNSUPPORTED_MEDIA_TYPE(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "지원하지 않는 형식입니다."),

    VERSION_CONFLICT(HttpStatus.CONFLICT, "다른 곳에서 먼저 변경됐습니다. 새로고침 후 다시 시도해 주세요."),
    IDEMPOTENCY_KEY_REUSED(HttpStatus.CONFLICT, "같은 요청 식별자로 다른 내용이 접수됐습니다."),
    IDEMPOTENCY_REQUEST_IN_PROGRESS(HttpStatus.CONFLICT, "같은 요청이 처리 중입니다. 잠시 후 다시 시도해 주세요."),

    /** 스키마에 있는 필드에 허용되지 않는 값이 실린 경우(§1.2 (b)). fieldErrors를 채운다. */
    VALIDATION_FAILED(HttpStatus.UNPROCESSABLE_CONTENT, "입력값을 확인해 주세요."),

    RATE_LIMITED(HttpStatus.TOO_MANY_REQUESTS, "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요."),

    /** 제공자 연결·응답 실패이며 원 요청 미도달이 확인됨. */
    PROVIDER_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "결제 제공자와 통신할 수 없습니다. 잠시 후 다시 시도해 주세요."),
    /** 결과 판별 불가. 마커가 남아 있고 이후 복구는 조회 전용이다(§1.7). */
    PROVIDER_RESULT_UNKNOWN(HttpStatus.SERVICE_UNAVAILABLE, "처리 결과를 확인하고 있습니다. 잠시 후 다시 확인해 주세요."),

    INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "일시적인 오류가 발생했습니다.");

    private final HttpStatus status;
    private final String message;

    ErrorCode(HttpStatus status, String message) {
        this.status = status;
        this.message = message;
    }

    public HttpStatus status() {
        return status;
    }

    public String defaultMessage() {
        return message;
    }
}
