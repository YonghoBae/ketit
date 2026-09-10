package com.getit.account.dto;

import com.getit.account.PhoneVerification;
import com.getit.common.time.Kst;
import java.time.OffsetDateTime;

/**
 * 인증 발급의 응답. 형태의 정본은 docs/api/account-api.md §3이다.
 *
 * <p><b>코드가 응답에 들어 있다.</b> MO 방식에서 코드는 사용자가 문자로 보내야 하는 값이므로
 * 화면에 표시해야 한다 — 비밀이 아니다. 증명하는 것은 코드를 아는 것이 아니라 그 번호에서
 * 발신했다는 사실이다.
 *
 * @param sendTo  사용자가 문자를 보낼 번호
 * @param smsUri  모바일에서 누르면 본문이 채워진 문자 앱이 열린다
 * @param qrCode  PC에서 폰으로 스캔할 QR. 모바일 요청에는 {@code null}이다
 */
public record PhoneVerificationResponse(
        Long id, String code, String sendTo, String smsUri, String qrCode,
        OffsetDateTime expiresAt) {

    public static PhoneVerificationResponse of(
            PhoneVerification verification, String sendTo, String smsUri, String qrCode) {
        return new PhoneVerificationResponse(
                verification.getId(),
                verification.getCode(),
                sendTo,
                smsUri,
                qrCode,
                Kst.at(verification.getExpiresAt()));
    }
}
