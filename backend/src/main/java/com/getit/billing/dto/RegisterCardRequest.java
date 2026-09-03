package com.getit.billing.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * 자동결제 카드 등록. 검증 규칙의 정본은 docs/api/trade-api.md §2다.
 *
 * <p><b>카드 원문 다섯 필드는 저장되지 않는다.</b> 제공자 호출에만 쓰이고 응답·로그·DB 어디에도
 * 남지 않는다(§1.8). 그래서 {@code toString}을 재정의해 실수로 로그에 실려도 새지 않게 한다.
 *
 * <p>{@code cardNumber}만 별도 오류코드({@code CARD_NUMBER_INVALID})가 있어서 서비스가 직접
 * 판정한다 — Bean Validation으로 잡으면 {@code VALIDATION_FAILED}가 되어 계약과 어긋난다.
 */
public record RegisterCardRequest(
        @NotBlank String cardNumber,
        @NotBlank @Pattern(regexp = "\\d{2}") String cardExpirationYear,
        @NotBlank @Pattern(regexp = "\\d{2}") String cardExpirationMonth,
        @NotBlank @Pattern(regexp = "\\d{2}") String cardPassword,
        @NotBlank @Pattern(regexp = "\\d{6}|\\d{10}") String customerIdentityNumber,
        @NotBlank @Size(max = 20) String issuerCode,
        @NotBlank @Size(max = 30) String alias) {

    @Override
    public String toString() {
        return "RegisterCardRequest[issuerCode=%s, alias=%s, 카드정보 비노출]"
                .formatted(issuerCode, alias);
    }
}
