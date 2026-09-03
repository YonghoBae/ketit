package com.getit.account;

import java.time.Instant;

/**
 * 공개 리뷰 목록의 한 줄. 저장소가 {@code review}와 {@code user}를 조인해 만든다.
 *
 * <p><b>{@code orderId}와 {@code reviewerId}가 없다.</b> 누가 무엇을 언제 샀는지가 공개되면
 * 안 되므로 공개 응답에 싣지 않으며(account-api.md §5), 조회 단계에서 아예 꺼내지 않는다.
 */
public record ReviewRow(Long id, String reviewerNickname, int score, String comment, Instant createdAt) {
}
