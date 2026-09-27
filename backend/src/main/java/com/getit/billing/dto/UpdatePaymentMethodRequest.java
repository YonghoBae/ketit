package com.getit.billing.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * 별칭 수정 또는 카드 교체. 정본은 docs/api/trade-api.md §2 PATCH다.
 *
 * <p>카드 교체 필드 다섯은 함께 오거나 함께 없어야 한다. 하나도 없고 {@code alias}도 없으면
 * 422다 — 바꿀 것이 없는 요청은 성공이 아니다.
 *
 * <p>카드 필드의 형식 제약은 등록과 같다. {@code @Pattern}은 {@code null}을 통과시키므로
 * "없으면 별칭만 수정"이 그대로 성립한다. 형식을 여기서 보지 않으면 교체 경로만 아무 값이나
 * 제공자까지 흘러간다.
 *
 * <p>{@code version}이 {@code Integer}인 이유는 누락이 422가 아니라 400
 * {@code VERSION_REQUIRED}이기 때문이다(§1.4).
 */
public record UpdatePaymentMethodRequest(
        Integer version,
        @Size(min = 1, max = 30, message = "카드 이름은 1자 이상 30자 이하로 입력해 주세요.") String alias,
        String cardNumber,
        @Pattern(regexp = "\\d{2}", message = "유효기간 연도는 끝 두 자리로 입력해 주세요. 예: 28")
        String cardExpirationYear,
        @Pattern(regexp = "0[1-9]|1[0-2]", message = "유효기간 월은 01부터 12까지 두 자리로 입력해 주세요.")
        String cardExpirationMonth,
        @Pattern(regexp = "\\d{2}", message = "카드 비밀번호 앞 두 자리를 입력해 주세요.")
        String cardPassword,
        @Pattern(regexp = "\\d{6}|\\d{10}",
                message = "개인은 생년월일 6자리, 사업자는 사업자등록번호 10자리를 입력해 주세요.")
        String customerIdentityNumber) {

    public boolean hasAnyCardField() {
        return cardNumber != null || cardExpirationYear != null || cardExpirationMonth != null
                || cardPassword != null || customerIdentityNumber != null;
    }

    public boolean hasAllCardFields() {
        return cardNumber != null && cardExpirationYear != null && cardExpirationMonth != null
                && cardPassword != null && customerIdentityNumber != null;
    }

    @Override
    public String toString() {
        return "UpdatePaymentMethodRequest[version=%s, alias=%s, 카드정보 비노출]"
                .formatted(version, alias);
    }
}
