package com.getit.account.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * 1원 인증코드 제출. 정본은 docs/api/trade-api.md §2
 * {@code POST /api/linked-accounts/{linkedAccountId}/verify}다.
 *
 * <p><b>저장하지 않는다.</b> 검증 후 즉시 폐기하며 응답·알림·로그 어디에도 싣지 않는다(§1.8).
 * 서버가 4자 숫자를 먼저 걸러내므로 제공자 {@code A1090}은 정상 경로에서 발생하지 않는다.
 */
public record VerifyAuthCodeRequest(

        @NotBlank(message = "인증 코드를 입력해 주세요.")
        @Pattern(regexp = "\\d{4}", message = "인증 코드는 숫자 4자리입니다.")
        String authCode) {
}
