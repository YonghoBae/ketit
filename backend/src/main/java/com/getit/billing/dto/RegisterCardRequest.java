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
 *
 * <p><b>카드사는 받지 않는다.</b> 카드번호를 검증한 제공자가 응답으로 알려주므로 사용자의
 * 자기 신고를 믿을 이유가 없다. 예전에는 이 필드가 있었고 길이만 검사해 그대로 저장했다 —
 * 신한카드를 등록하며 {@code KB}라고 적으면 영구히 국민카드로 표시됐다. 스키마에 없는 필드는
 * 400이므로 {@code issuerCode}를 보내던 클라이언트는 고쳐야 한다(escrow §1.2).
 */
public record RegisterCardRequest(
        @NotBlank(message = "카드번호를 입력해 주세요.") String cardNumber,

        @NotBlank(message = "카드 유효기간을 입력해 주세요.")
        @Pattern(regexp = "\\d{2}", message = "유효기간 연도는 끝 두 자리로 입력해 주세요. 예: 28")
        String cardExpirationYear,

        @NotBlank(message = "카드 유효기간을 입력해 주세요.")
        @Pattern(regexp = "0[1-9]|1[0-2]", message = "유효기간 월은 01부터 12까지 두 자리로 입력해 주세요.")
        String cardExpirationMonth,

        @NotBlank(message = "카드 비밀번호를 입력해 주세요.")
        @Pattern(regexp = "\\d{2}", message = "카드 비밀번호 앞 두 자리를 입력해 주세요.")
        String cardPassword,

        @NotBlank(message = "생년월일 또는 사업자등록번호를 입력해 주세요.")
        @Pattern(regexp = "\\d{6}|\\d{10}",
                message = "개인은 생년월일 6자리, 사업자는 사업자등록번호 10자리를 입력해 주세요.")
        String customerIdentityNumber,

        @NotBlank(message = "카드 이름을 입력해 주세요.")
        @Size(max = 30, message = "카드 이름은 30자 이하로 입력해 주세요.")
        String alias) {

    @Override
    public String toString() {
        return "RegisterCardRequest[alias=%s, 카드정보 비노출]".formatted(alias);
    }
}
