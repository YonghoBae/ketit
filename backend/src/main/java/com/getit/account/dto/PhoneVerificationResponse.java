package com.getit.account.dto;

import com.getit.account.PhoneVerification;
import com.getit.common.time.Kst;
import java.time.OffsetDateTime;

/**
 * 인증코드 발송 요청의 응답. 형태의 정본은 docs/api/account-api.md §3이다.
 *
 * <p><b>인증코드는 이 응답에 없다.</b> 코드는 SMS 본문으로만 전달되고 DB에는 해시만 남는다.
 */
public record PhoneVerificationResponse(
        Long id, String phoneNumber, OffsetDateTime expiresAt, int remainingAttempts) {

    public static PhoneVerificationResponse of(PhoneVerification verification) {
        return new PhoneVerificationResponse(
                verification.getId(),
                verification.getPhoneNumber(),
                Kst.at(verification.getExpiresAt()),
                verification.remainingAttempts());
    }
}
