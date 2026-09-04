package com.getit.account;

import com.getit.account.dto.LinkAccountRequest;
import com.getit.account.dto.LinkedAccountResponse;
import com.getit.account.dto.LinkedAccountsResponse;
import com.getit.account.dto.VerifyAuthCodeRequest;
import com.getit.common.idempotency.Idempotent;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 연결계좌 API. 계약의 정본은 docs/api/trade-api.md §2(두 POST)와 account-api.md §8(GET)이다.
 *
 * <p><b>판매자 정산 수취 전용이다.</b> 환불은 토스페이먼츠 카드 취소이므로 구매자는 이 경로를
 * 쓸 일이 없다({@code AP-PAY-011}, {@code ACC-BANK-001}).
 *
 * <p>변경 두 경로에 {@code Idempotency-Key}가 필수다 — 1원 송금이 금전을 움직이는 외부 호출이기
 * 때문이다(§1.6). 연결은 생성 스코프, 검증은 {@code LINKED_ACCOUNT:<id>} 스코프다.
 * {@code linked_account}는 {@code version}을 두지 않는다(인증 후 값이 바뀌지 않는다).
 */
@RestController
@RequestMapping("/api/linked-accounts")
@Tag(name = "연결계좌", description = "판매자 정산 수취 계좌의 1원 인증")
public class LinkedAccountController {

    private final LinkedAccountService linkedAccountService;

    public LinkedAccountController(LinkedAccountService linkedAccountService) {
        this.linkedAccountService = linkedAccountService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Idempotent(operation = "LINK_ACCOUNT", resourceType = "LINKED_ACCOUNT")
    @Operation(summary = "계좌 연결과 1원 인증 시작",
            description = "예금주를 금융망에서 조회해 저장하고 1원을 보냅니다. 인증코드는 저장하지 않습니다.")
    public LinkedAccountResponse link(@Valid @RequestBody LinkAccountRequest request) {
        return linkedAccountService.link(request);
    }

    @PostMapping("/{linkedAccountId}/verify")
    @Idempotent(operation = "VERIFY_LINKED_ACCOUNT", resourceType = "LINKED_ACCOUNT",
            idPathVariable = "linkedAccountId")
    @Operation(summary = "1원 인증코드 검증",
            description = "성공한 시점에만 기존 인증 계좌를 대체합니다. 실패하면 기존 계좌가 그대로 유효합니다.")
    public LinkedAccountResponse verify(
            @PathVariable Long linkedAccountId,
            @Valid @RequestBody VerifyAuthCodeRequest request) {
        return linkedAccountService.verify(linkedAccountId, request);
    }

    @GetMapping
    @Operation(summary = "본인 계좌 연결 상태",
            description = "인증 완료 계좌와 진행 중 계좌를 한 번에 돌려줍니다. 계좌가 없어도 200입니다.")
    public LinkedAccountsResponse status() {
        return linkedAccountService.status();
    }
}
