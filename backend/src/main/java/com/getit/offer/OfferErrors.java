package com.getit.offer;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.error.FieldErrorItem;
import java.util.List;
import org.springframework.http.HttpStatus;

final class OfferErrors {
    private OfferErrors() { }

    static ApiException malformed() { return ApiException.of(ErrorCode.MALFORMED_REQUEST); }
    static ApiException invalid(String field, String message) {
        return ApiException.validation(List.of(new FieldErrorItem(field, "INVALID", message)));
    }
    static ApiException notFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "PRICE_OFFER_NOT_FOUND", "가격제안을 찾을 수 없습니다.");
    }
    static ApiException listingNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "LISTING_NOT_FOUND", "매물을 찾을 수 없습니다.");
    }
    static ApiException forbidden() {
        return ApiException.of(HttpStatus.FORBIDDEN, "PRICE_OFFER_ACCESS_FORBIDDEN", "가격제안에 접근할 권한이 없습니다.");
    }
    static ApiException listingForbidden() {
        return ApiException.of(HttpStatus.FORBIDDEN, "LISTING_ACCESS_FORBIDDEN", "매물에 접근할 권한이 없습니다.");
    }
    static ApiException conflict(String code) {
        return ApiException.of(HttpStatus.CONFLICT, code, "현재 상태에서는 요청을 처리할 수 없습니다.");
    }
    static ApiException notTransitionable() { return conflict("PRICE_OFFER_NOT_TRANSITIONABLE"); }

    /** 제안가 결제 경로(trade-api.md §4)의 오류 집합. 호출자는 BE-2다. */
    static ApiException payerForbidden() { return ApiException.of(ErrorCode.FORBIDDEN); }
    static ApiException notPayable() { return conflict("PRICE_OFFER_NOT_PAYABLE"); }
    static ApiException reservationExpired() { return conflict("RESERVATION_EXPIRED"); }
}
