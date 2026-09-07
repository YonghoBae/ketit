package com.getit.listing;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * 매물 등록 선행조건 확인({@code LIST-REG-007}, 2026-09-01 개정).
 *
 * <p>인증 완료 계좌와 활성 결제수단을 <b>둘 다</b> 갖고 있어야 등록할 수 있다. 계좌는 정산받을
 * 곳이고, 결제수단은 판매자가 취소했을 때 페널티를 청구할 대상이다.
 *
 * <p><b>다른 어떤 검증보다 먼저 확인한다</b>(listing-api.md §3 검증 순서 0단계). 스키마 검증보다도
 * 앞이다 — 정산받을 곳이 없는 판매는 폼 오류를 고쳐 봐야 결국 막히기 때문이다.
 *
 * <p>{@code linked_account}는 BE-1, {@code payment_method}는 BE-2 소유라 여기서는 {@link JdbcClient}로
 * 읽기만 한다. 엔터티를 만들면 그쪽 티켓과 충돌한다.
 */
@Component
public class SellerEligibilityReader {

    private final JdbcClient jdbcClient;

    public SellerEligibilityReader(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /** 둘 중 하나라도 없으면 409를 던진다. 계좌를 먼저 본다(§3 오류 표 순서). */
    public void requireEligible(Long sellerId) {
        if (!hasVerifiedAccount(sellerId)) {
            throw ListingErrors.linkedAccountNotVerified();
        }
        if (!hasActivePaymentMethod(sellerId)) {
            throw ListingErrors.paymentMethodNotRegistered();
        }
    }

    private boolean hasVerifiedAccount(Long sellerId) {
        return jdbcClient.sql("""
                        SELECT 1 FROM linked_account
                        WHERE user_id = :id AND verified_at IS NOT NULL
                        LIMIT 1
                        """)
                .param("id", sellerId)
                .query(Integer.class)
                .optional()
                .isPresent();
    }

    /**
     * 활성 결제수단 보유 여부.
     *
     * <p>{@code billing_key IS NULL}인 등록 확정 전 창구간을 제외한다(ERD §3.5). 그 상태의
     * 카드로는 페널티를 청구할 수 없으므로 "등록됐다"고 볼 수 없다. 지연 해지 요청이 걸린
     * 카드({@code revocation_requested_at})도 곧 사라질 카드라 제외한다.
     */
    private boolean hasActivePaymentMethod(Long sellerId) {
        return jdbcClient.sql("""
                        SELECT 1 FROM payment_method
                        WHERE user_id = :id
                          AND status = 'ACTIVE'
                          AND billing_key IS NOT NULL
                          AND revocation_requested_at IS NULL
                        LIMIT 1
                        """)
                .param("id", sellerId)
                .query(Integer.class)
                .optional()
                .isPresent();
    }
}
