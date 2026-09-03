package com.getit.account.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * 공개 리뷰 목록. 커서 페이지네이션 세 필드(trade-api.md §1.3)에 판매자 요약 둘을 더한 형태다
 * (account-api.md §5).
 *
 * <p>{@link com.getit.common.page.CursorPage}를 그대로 쓰지 않는 이유는 그 요약 둘 때문이다.
 * 페이지마다 같은 값이 실리지만, 목록만 보고 판단하지 않도록 평균과 총 건수를 함께 준다.
 *
 * @param reviewScore 리뷰가 0건이면 {@code null}이다 — 0.00이 아니다({@code ACC-REV-006})
 */
public record SellerReviewsResponse(
        List<SellerReviewItem> items,
        String nextCursor,
        boolean hasNext,
        BigDecimal reviewScore,
        long reviewCount) {
}
