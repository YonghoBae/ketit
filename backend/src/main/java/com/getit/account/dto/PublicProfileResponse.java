package com.getit.account.dto;

import com.getit.account.SellerStatus;
import com.getit.account.User;
import java.math.BigDecimal;

/**
 * 프로필의 <b>공개 표현</b>. 필드 집합의 정본은 docs/api/account-api.md §1.6이다.
 *
 * <p>일곱 필드가 전부다. {@code sellSuspendedUntil}·이메일·휴대전화번호·포인트는 <b>여기 없다</b>
 * ({@code ACC-PROF-004}). 계좌·결제수단·주문 내역·위반 기록도 없다. {@code profileImageUrl}은
 * {@code ACC-PROF-004}가 공개 항목을 다섯으로 늘리며 추가됐다.
 *
 * <p>본인 표현과 <b>별개의 타입</b>인 것이 요점이다. 같은 응답에서 요청자 신원에 따라 필드를
 * 빼는 방식이면 언젠가 한 필드가 새어 나간다.
 *
 * @param sellerCancelledOrderCount 그 판매자의 {@code CANCELLED} 주문 집계({@code ACC-PROF-005})
 */
public record PublicProfileResponse(
        Long id,
        String nickname,
        BigDecimal reviewScore,
        int encoreVibeScore,
        SellerStatus sellerStatus,
        long sellerCancelledOrderCount,
        String profileImageUrl) {

    public static PublicProfileResponse of(User user, long sellerCancelledOrderCount) {
        return new PublicProfileResponse(
                user.getId(),
                user.getNickname(),
                user.getReviewScore(),
                user.getEncoreVibeScore(),
                user.getSellerStatus(),
                sellerCancelledOrderCount,
                ProfileImageResponse.urlOf(user.getProfileImageKey()));
    }
}
