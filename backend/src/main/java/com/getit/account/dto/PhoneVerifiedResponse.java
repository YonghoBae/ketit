package com.getit.account.dto;

import com.getit.account.User;
import com.getit.common.time.Kst;
import java.time.OffsetDateTime;

/**
 * 검증 성공의 응답. 형태의 정본은 docs/api/account-api.md §3이다.
 */
public record PhoneVerifiedResponse(
        String phoneNumber, boolean phoneVerified, OffsetDateTime phoneVerifiedAt) {

    public static PhoneVerifiedResponse of(User user) {
        return new PhoneVerifiedResponse(
                user.getPhoneNumber(),
                user.getPhoneVerifiedAt() != null,
                Kst.at(user.getPhoneVerifiedAt()));
    }
}
