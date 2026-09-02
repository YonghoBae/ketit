package com.getit.common.error;

import java.util.List;

/**
 * 모든 오류 응답의 형태. docs/conventions/rest-api-convention.md §7.1이 정본이다.
 *
 * <p>세 필드가 전부다. 클라이언트는 {@code message}가 아니라 {@code code}로 분기한다.
 * {@code fieldErrors}는 값 검증 실패에서만 채우며 그 밖에서는 빈 배열이고 절대 null이 아니다.
 */
public record ErrorResponse(String code, String message, List<FieldErrorItem> fieldErrors) {

    public static ErrorResponse of(String code, String message) {
        return new ErrorResponse(code, message, List.of());
    }

    public static ErrorResponse of(ErrorCode code) {
        return new ErrorResponse(code.name(), code.defaultMessage(), List.of());
    }

    public static ErrorResponse validation(String message, List<FieldErrorItem> fieldErrors) {
        return new ErrorResponse(ErrorCode.VALIDATION_FAILED.name(), message, List.copyOf(fieldErrors));
    }
}
