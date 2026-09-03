package com.getit.payment;

import com.getit.payment.dto.PaymentDetailResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 결제 조회. 계약의 정본은 docs/api/trade-api.md §4다.
 *
 * <p>결제를 <b>바꾸는</b> 경로는 없다. 상태 전이는 전부 매칭·구매·대사·환불이 소유하며,
 * 사용자가 결제 자체를 조작하는 조작은 존재하지 않는다.
 */
@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private final PaymentQueryService paymentQueryService;

    public PaymentController(PaymentQueryService paymentQueryService) {
        this.paymentQueryService = paymentQueryService;
    }

    @GetMapping("/{paymentId}")
    public PaymentDetailResponse detail(@PathVariable Long paymentId) {
        return paymentQueryService.detail(paymentId);
    }
}
