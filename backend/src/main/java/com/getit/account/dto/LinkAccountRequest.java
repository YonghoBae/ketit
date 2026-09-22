package com.getit.account.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * 계좌 연결 요청. 정본은 docs/api/trade-api.md §2 {@code POST /api/linked-accounts}다.
 *
 * <p>{@code bankCode}·{@code holderName}은 <b>저장값이 아니다.</b> 저장은 예금주 조회 응답을
 * 쓰며 이 입력은 조회 대상 확인용이다({@code AC-ACC-BANK-002}). 불일치는 거부 사유가 아니다.
 */
public record LinkAccountRequest(

        @NotBlank(message = "은행을 선택해 주세요.")
        @Pattern(regexp = "\\d{3}", message = "은행 코드는 숫자 3자리입니다.")
        String bankCode,

        @NotBlank(message = "계좌번호를 입력해 주세요.")
        @Pattern(regexp = "\\d{1,16}", message = "계좌번호는 숫자 16자 이하입니다.")
        String accountNo,

        @NotBlank(message = "예금주명을 입력해 주세요.")
        @Size(min = 1, max = 60, message = "예금주명은 60자 이하로 입력해 주세요.")
        String holderName) {
}
