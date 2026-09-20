package com.getit.account.dto;

import com.getit.account.ReviewRow;
import com.getit.common.time.Kst;
import java.time.OffsetDateTime;

/**
 * 공개 리뷰 목록의 한 항목.
 *
 * <p><b>{@code orderId}와 {@code reviewerId}가 없다</b>(account-api.md §5). 누가 무엇을 언제
 * 샀는지가 공개되면 안 된다.
 */
public record SellerReviewItem(
        Long id, String reviewerNickname, int score, String comment, OffsetDateTime createdAt) {

    public static SellerReviewItem of(ReviewRow row) {
        return new SellerReviewItem(
                row.id(), row.reviewerNickname(), row.score(), row.comment(),
                Kst.at(row.createdAt()));
    }
}
