package com.getit.account.dto;

import com.getit.account.Review;
import com.getit.common.time.Kst;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * 리뷰 작성의 응답. 형태의 정본은 docs/api/account-api.md §5다.
 *
 * <p>{@code reviewerId}를 넣지 않고 닉네임만 노출한다 — 공개 표현의 식별 값은 닉네임이다.
 *
 * @param sellerReviewScore     이 리뷰를 반영한 <b>전체 평균 재계산</b> 결과({@code ACC-REV-005})
 * @param sellerEncoreVibeScore 이 리뷰의 점수별 고정 가감치만큼 <b>증분</b>된 값
 *                              ({@code ACC-VIBE-001}). 평균이 아니라 델타 누적이다
 */
public record ReviewResponse(
        Long id,
        Long orderId,
        Long sellerId,
        String reviewerNickname,
        int score,
        String comment,
        OffsetDateTime createdAt,
        BigDecimal sellerReviewScore,
        int sellerEncoreVibeScore) {

    public static ReviewResponse of(
            Review review,
            String reviewerNickname,
            BigDecimal sellerReviewScore,
            int sellerEncoreVibeScore) {
        return new ReviewResponse(
                review.getId(),
                review.getOrderId(),
                review.getSellerId(),
                reviewerNickname,
                review.getScore(),
                review.getComment(),
                Kst.at(review.getCreatedAt()),
                sellerReviewScore,
                sellerEncoreVibeScore);
    }
}
