package com.getit.billing;

import com.getit.billing.dto.PaymentMethodResponse;
import com.getit.billing.dto.PaymentMethodRevocationResponse;
import com.getit.billing.dto.RegisterCardRequest;
import com.getit.billing.dto.UpdatePaymentMethodRequest;
import com.getit.common.error.ApiException;
import com.getit.common.error.FieldErrorItem;
import com.getit.common.idempotency.Idempotent;
import com.getit.common.page.CursorPage;
import com.getit.common.page.CursorPageRequest;
import com.getit.common.web.QueryParameters;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 결제수단 API. 계약의 정본은 docs/api/trade-api.md §2다.
 *
 * <p>변경 세 경로 모두 {@code Idempotency-Key}가 필수다 — 금전을 움직이는 제공자 호출이 붙기
 * 때문이다(§1.6). 등록만 생성 스코프이고 수정·해지는 {@code PAYMENT_METHOD:<id>} 스코프다.
 *
 * <p>{@code DELETE}는 본문이 없으므로 {@code version}을 쿼리로 받는다(§1.4).
 *
 * <p><b>결제수단은 구매자 전용이 아니다.</b> 구매자는 자동구매 승인용으로, 판매자는 취소 페널티
 * 청구용으로 같은 결제수단을 등록한다(2026-09-01 개정). 역할에 따라 경로가 갈리지 않는다.
 */
@RestController
@RequestMapping("/api/payment-methods")
@Tag(name = "결제수단", description = "자동결제 카드 등록·조회·수정·해지")
public class PaymentMethodController {

    private final PaymentMethodService paymentMethodService;

    public PaymentMethodController(PaymentMethodService paymentMethodService) {
        this.paymentMethodService = paymentMethodService;
    }

    @PostMapping("/automatic")
    @ResponseStatus(HttpStatus.CREATED)
    @Idempotent(operation = "REGISTER_PAYMENT_METHOD", resourceType = "PAYMENT_METHOD")
    @Operation(summary = "자동결제 카드 등록",
            description = "토스페이먼츠 빌링키를 발급받습니다. 카드 원문은 저장되지 않습니다.")
    public PaymentMethodResponse register(@Valid @RequestBody RegisterCardRequest request) {
        return paymentMethodService.register(request);
    }

    @GetMapping
    @Operation(summary = "결제수단 목록",
            description = "본인 결제수단을 최신순으로 돌려줍니다. status로 거를 수 있습니다.")
    public CursorPage<PaymentMethodResponse> list(
            @Parameter(description = "ACTIVE 또는 REVOKED. 생략하면 전체")
            @RequestParam(required = false) String status,
            CursorPageRequest page,
            HttpServletRequest request) {
        QueryParameters.requireOnly(request, "status", "cursor", "limit");
        return paymentMethodService.list(parseStatus(status), page);
    }

    @PatchMapping("/{paymentMethodId}")
    @Idempotent(operation = "UPDATE_PAYMENT_METHOD", resourceType = "PAYMENT_METHOD",
            idPathVariable = "paymentMethodId")
    @Operation(summary = "별칭 수정 또는 카드 교체",
            description = "카드 교체는 새 빌링키를 발급받아 덮어씁니다. 결제수단 id는 바뀌지 않습니다.")
    public PaymentMethodResponse update(
            @PathVariable Long paymentMethodId,
            @Valid @RequestBody UpdatePaymentMethodRequest request) {
        return paymentMethodService.update(paymentMethodId, request);
    }

    @DeleteMapping("/{paymentMethodId}")
    @Idempotent(operation = "REVOKE_PAYMENT_METHOD", resourceType = "PAYMENT_METHOD",
            idPathVariable = "paymentMethodId")
    @Operation(summary = "결제수단 해지",
            description = "연결된 ACTIVE 자동구매는 즉시 종료하고, 결제 진행 중이면 해지를 미룹니다.")
    public PaymentMethodRevocationResponse revoke(
            @PathVariable Long paymentMethodId,
            @RequestParam(required = false) Integer version,
            HttpServletRequest request) {
        QueryParameters.requireOnly(request, "version");
        return paymentMethodService.revoke(paymentMethodId, version);
    }

    /**
     * {@code status}를 직접 읽는다. 스프링 기본 바인딩이면 어휘 밖 값이 400으로 나가지만
     * §2는 값 문제이므로 422다.
     */
    private static PaymentMethodStatus parseStatus(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return PaymentMethodStatus.valueOf(raw.trim());
        } catch (IllegalArgumentException e) {
            throw ApiException.validation(List.of(new FieldErrorItem(
                    "status", "UNKNOWN_STATUS", "status는 ACTIVE 또는 REVOKED입니다.")));
        }
    }
}
