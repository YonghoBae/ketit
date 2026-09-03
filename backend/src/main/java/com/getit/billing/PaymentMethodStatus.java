package com.getit.billing;

/**
 * 결제수단 상태. 어휘의 정본은
 * docs/requirements/automatic-purchase-requirements.md §3이고 전이는 ERD §5.7이다.
 *
 * <p>둘이 전부다. 등록이 확정되기 전의 창구간을 표현하는 중간 상태를 만들지 않는다 —
 * 그 구간은 {@code ACTIVE}이면서 {@code billing_key IS NULL}인 상태로 나타난다(ERD §3.5).
 */
public enum PaymentMethodStatus {
    ACTIVE,
    REVOKED
}
