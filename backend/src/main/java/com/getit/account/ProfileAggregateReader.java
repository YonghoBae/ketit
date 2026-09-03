package com.getit.account;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * 프로필 응답에 들어가는 두 집계. 둘 다 <b>별도 컬럼이 아니다</b>
 * ({@code ACC-PROF-005}, {@code ACC-SANCT-004}).
 *
 * <p>{@code listing}·{@code order}는 다른 영역의 테이블이라 이 패키지에 엔터티가 없다. 그래서
 * 네이티브 조회로 센다. {@link com.getit.contract} 인터페이스를 새로 만들지 않은 이유는 그
 * 규칙이 통제하는 것이 <b>쓰기 소유권</b>이기 때문이다 — 상태를 바꾸지 않는 집계 읽기는
 * 상태 전이 규칙이 두 벌이 될 위험이 없다.
 */
@Component
public class ProfileAggregateReader {

    private final JdbcClient jdbcClient;

    public ProfileAggregateReader(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /**
     * 그 판매자의 {@code CANCELLED} 주문 수({@code ACC-PROF-005}).
     *
     * <p>판매자 축은 {@code order}가 아니라 {@code listing.seller_id}다 — 주문은 구매자만
     * 직접 들고 있다. {@code order}는 MySQL 예약어라 백틱으로 감싼다.
     */
    public long cancelledOrderCount(Long sellerId) {
        return jdbcClient.sql("""
                SELECT COUNT(*)
                  FROM `order` o
                  JOIN listing l ON l.id = o.listing_id
                 WHERE l.seller_id = :sellerId
                   AND o.status = 'CANCELLED'
                """).param("sellerId", sellerId).query(Long.class).single();
    }

    /**
     * 재활성화를 기다리는 매물 수({@code ACC-SANCT-004}).
     *
     * <p>정지 기간이 끝나도 매물은 자동으로 다시 팔리지 않는다 — {@code AVAILABLE} 복귀는
     * 판매자의 직접 재활성화뿐이다({@code LIST-STATE-006}). 소프트 삭제된 매물은 세지 않는다.
     */
    public long reactivationPendingListingCount(Long sellerId) {
        return jdbcClient.sql("""
                SELECT COUNT(*)
                  FROM listing
                 WHERE seller_id = :sellerId
                   AND status = 'SUSPENDED_BY_POLICY'
                   AND deleted_at IS NULL
                """).param("sellerId", sellerId).query(Long.class).single();
    }
}
