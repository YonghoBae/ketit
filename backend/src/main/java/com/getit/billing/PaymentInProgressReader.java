package com.getit.billing;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * 그 결제수단으로 진행 중인 결제가 있는지 읽는다.
 *
 * <p>{@code payment}는 BE-2가 쓰기를 소유하는 테이블이라 여기서는 읽기만 한다. 카드 교체가
 * 직렬화 불변식을 깨뜨리지 못하게 막는 용도다({@code AP-PAY-002}) — 승인 중인 결제의 빌링키가
 * 도중에 바뀌면 그 승인의 결과를 어느 카드에 귀속시킬지 알 수 없게 된다.
 */
@Component
public class PaymentInProgressReader {

    private final JdbcClient jdbcClient;

    public PaymentInProgressReader(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /** {@code REQUESTED}·{@code UNKNOWN} 결제가 하나라도 있으면 참이다. */
    public boolean hasInProgressPayment(Long paymentMethodId) {
        return jdbcClient.sql("""
                SELECT COUNT(*)
                  FROM payment
                 WHERE payment_method_id = :id
                   AND status IN ('REQUESTED', 'UNKNOWN')
                """).param("id", paymentMethodId).query(Long.class).single() > 0;
    }
}
