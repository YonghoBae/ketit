package com.getit.common.error;

/**
 * 값 검증 실패 한 건. docs/api/trade-api.md §1.10의 fieldErrors 원소다.
 *
 * @param field   요청 본문의 필드 경로(camelCase)
 * @param code    필드 단위 오류코드(대문자 SNAKE_CASE)
 * @param message 사용자에게 보여줄 한국어 문구
 */
public record FieldErrorItem(String field, String code, String message) {
}
