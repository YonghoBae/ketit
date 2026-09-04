package com.getit.account.dto;

import com.getit.account.LinkedAccount;
import com.getit.common.time.Kst;
import java.util.List;

/**
 * 연결계좌 표현. 정본은 docs/api/trade-api.md §2이고 account-api.md §8이 같은 필드 집합을 쓴다.
 *
 * <p><b>계좌번호 원문을 내보내지 않는다.</b> 앞 6자리와 뒤 4자리만 남기고 가운데를 가린다.
 * {@code authText}·{@code authCode}·기관 인증정보·제공자 원문 payload도 이 표현에 없다(§1.8).
 */
public record LinkedAccountResponse(
        Long id,
        String bankCode,
        String maskedAccountNo,
        String holderName,
        boolean verified,
        String verifiedAt,
        List<String> purpose) {

    /** 정산 수취가 유일한 용도다. 환불은 카드 취소라 이 계좌를 쓰지 않는다({@code AP-PAY-011}). */
    private static final List<String> SETTLEMENT_ONLY = List.of("SETTLEMENT");

    public static LinkedAccountResponse from(LinkedAccount account) {
        return new LinkedAccountResponse(
                account.getId(),
                account.getBankCode(),
                mask(account.getAccountNo()),
                account.getHolderName(),
                account.getVerifiedAt() != null,
                account.getVerifiedAt() == null ? null : Kst.format(account.getVerifiedAt()),
                SETTLEMENT_ONLY);
    }

    /** 앞 6·뒤 4를 남긴다. 10자 이하면 남길 것이 없으므로 전부 가린다. */
    private static String mask(String accountNo) {
        if (accountNo.length() <= 10) {
            return "*".repeat(accountNo.length());
        }
        return accountNo.substring(0, 6)
                + "*".repeat(accountNo.length() - 10)
                + accountNo.substring(accountNo.length() - 4);
    }
}
