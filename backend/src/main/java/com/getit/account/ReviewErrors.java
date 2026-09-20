package com.getit.account;

import com.getit.common.error.ApiException;
import org.springframework.http.HttpStatus;

/**
 * 리뷰 영역의 도메인 오류. 정본은 docs/api/account-api.md §5다.
 */
public final class ReviewErrors {

    private ReviewErrors() {
    }

    /** 그런 주문이 없다. 남의 주문은 404가 아니라 403이다(escrow §1.2 (c)). */
    public static ApiException orderNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "주문을 찾을 수 없습니다.");
    }

    /**
     * 주문이 {@code CONFIRMED}가 아니다({@code ACC-REV-002}).
     *
     * <p>구매확정과 자동확정 모두 {@code CONFIRMED}라 둘 다 리뷰 대상이고, 분쟁이
     * {@code SELLER_WON}으로 끝나 확정된 주문도 대상이다 — <b>심사 결과는 리뷰 작성 권한을
     * 제한하지 않는다.</b>
     */
    public static ApiException orderNotReviewable() {
        return ApiException.of(HttpStatus.CONFLICT, "ORDER_NOT_REVIEWABLE",
                "구매확정된 주문만 후기를 남길 수 있습니다.");
    }

    /** 그 주문에 이미 리뷰가 있다({@code ux_review_order}). 재전송도 여기로 온다. */
    public static ApiException reviewAlreadyExists() {
        return ApiException.of(HttpStatus.CONFLICT, "REVIEW_ALREADY_EXISTS",
                "이미 후기를 남긴 주문입니다.");
    }
}
