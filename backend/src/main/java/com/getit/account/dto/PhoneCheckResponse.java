package com.getit.account.dto;

import com.getit.account.PhoneVerification;
import com.getit.common.time.Kst;
import java.time.OffsetDateTime;

/**
 * 인증 확인의 응답. 형태의 정본은 docs/api/account-api.md §3이다.
 *
 * <p>{@code verified = false}는 오류가 아니다 — 사용자가 문자를 보내기 전에 눌렀거나 아직
 * 도착하지 않았을 뿐이며, 다시 누르면 된다. 이걸 409로 만들면 정상 흐름에서 오류 화면이 뜬다.
 */
public record PhoneCheckResponse(boolean verified, OffsetDateTime expiresAt) {

    public static PhoneCheckResponse of(PhoneVerification verification) {
        return new PhoneCheckResponse(
                verification.isVerified(), Kst.at(verification.getExpiresAt()));
    }
}
