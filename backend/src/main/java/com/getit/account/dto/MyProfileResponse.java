package com.getit.account.dto;

import com.getit.account.SellerStatus;
import com.getit.account.User;
import com.getit.common.time.Kst;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * 프로필의 <b>본인 표현</b>. 필드 집합의 정본은 docs/api/account-api.md §1.6이다.
 *
 * <p>공개 표현(§1.6)과 필드 집합이 다른 별개의 표현이다 — 같은 응답에서 요청자 신원에 따라
 * 필드를 빼지 않는다({@code ACC-PROF-004}). 비밀번호 원문·해시, 계좌, 결제수단, 위반 기록은
 * 어느 표현에도 없다.
 *
 * @param pointBalance                     {@code user.point_balance}. 내역은
 *                                         {@code GET /api/users/me/points}로 따로 조회한다
 * @param sellerCancelledOrderCount        그 판매자의 {@code CANCELLED} 주문 집계
 *                                         ({@code ACC-PROF-005}). 별도 컬럼이 아니다
 * @param reactivationPendingListingCount  {@code SUSPENDED_BY_POLICY} 매물 수 집계
 *                                         ({@code ACC-SANCT-004})
 */
public record MyProfileResponse(
        Long id,
        String nickname,
        String email,
        String phoneNumber,
        boolean phoneVerified,
        BigDecimal reviewScore,
        int encoreVibeScore,
        SellerStatus sellerStatus,
        OffsetDateTime sellSuspendedUntil,
        long sellerCancelledOrderCount,
        long reactivationPendingListingCount,
        int pointBalance,
        String profileImageUrl,
        int version) {

    /** 조회·수정 응답. 두 집계는 별도 컬럼이 아니라 매번 세는 값이다. */
    public static MyProfileResponse of(
            User user, long sellerCancelledOrderCount, long reactivationPendingListingCount) {
        return new MyProfileResponse(
                user.getId(),
                user.getNickname(),
                user.getEmail(),
                user.getPhoneNumber(),
                user.getPhoneVerifiedAt() != null,
                user.getReviewScore(),
                user.getEncoreVibeScore(),
                user.getSellerStatus(),
                Kst.at(user.getSellSuspendedUntil()),
                sellerCancelledOrderCount,
                reactivationPendingListingCount,
                user.getPointBalance(),
                ProfileImageResponse.urlOf(user.getProfileImageKey()),
                user.getVersion());
    }

    /**
     * 가입 직후의 표현. 두 집계는 정의상 0이다 — 주문도 매물도 아직 없다. {@code profileImageUrl}도
     * 가입 직후라 항상 {@code null}이다.
     *
     * <p>집계를 실제로 세는 조회는 프로필 조회({@code GET /api/users/me})가 소유한다.
     */
    public static MyProfileResponse ofNewUser(User user) {
        return new MyProfileResponse(
                user.getId(),
                user.getNickname(),
                user.getEmail(),
                user.getPhoneNumber(),
                user.getPhoneVerifiedAt() != null,
                user.getReviewScore(),
                user.getEncoreVibeScore(),
                user.getSellerStatus(),
                Kst.at(user.getSellSuspendedUntil()),
                0L,
                0L,
                user.getPointBalance(),
                null,
                user.getVersion());
    }
}
