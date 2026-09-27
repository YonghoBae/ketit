package com.getit.account.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 리뷰 작성. 검증 규칙의 정본은 docs/api/account-api.md §5다.
 *
 * <p>{@code score}는 1~5 정수다({@code ACC-REV-003}). 0·6은 422이고, 3.5처럼 정수가 아닌 값은
 * 역직렬화 단계에서 걸려 400이다. {@code comment}는 생략 가능하고 최대 1000자다.
 */
public record WriteReviewRequest(
        @NotNull(message = "별점을 선택해 주세요.")
        @Min(value = 1, message = "별점은 1점부터 5점까지 줄 수 있어요.")
        @Max(value = 5, message = "별점은 1점부터 5점까지 줄 수 있어요.")
        Integer score,

        @Size(max = 1000, message = "후기는 1000자 이하로 입력해 주세요.") String comment) {
}
