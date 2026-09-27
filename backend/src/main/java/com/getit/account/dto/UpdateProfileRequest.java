package com.getit.account.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * 닉네임 변경. 스키마의 정본은 docs/api/account-api.md §4 PATCH다.
 *
 * <p><b>바꿀 수 있는 것은 닉네임 하나다.</b> {@code sellerStatus}·{@code reviewScore}·
 * {@code email}·{@code phoneNumber}는 이 스키마에 없고, 본문에 실으면 400
 * {@code MALFORMED_REQUEST}다({@code ACC-PROF-003}, {@code ACC-SANCT-001}).
 *
 * <p>{@code version}은 {@code Integer}다 — 누락은 422가 아니라 400 {@code VERSION_REQUIRED}이므로
 * Bean Validation으로 잡지 않고 서비스가 판정한다(trade-api.md §1.4).
 */
public record UpdateProfileRequest(
        Integer version,
        @NotBlank(message = "닉네임을 입력해 주세요.")
        @Size(min = 1, max = 30, message = "닉네임은 30자 이하로 입력해 주세요.")
        String nickname) {
}
