package com.getit.account;

import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * 리뷰 작성이 필요로 하는 <b>주문 쪽 읽기</b>. {@code order}·{@code listing}의 쓰기 소유자는
 * 다른 영역이라 이 패키지에 엔터티를 만들지 않는다 — 만들면 그쪽 티켓과 충돌한다
 * ({@link com.getit.contract} 패키지 주석과 같은 이유다).
 *
 * <p>판매자를 {@code listing.seller_id}에서 가져오는 것이 요점이다. 주문은 구매자만 직접
 * 들고 있어서 판매자 축은 매물을 거쳐야 한다.
 */
@Component
public class ReviewableOrderReader {

    private final JdbcClient jdbcClient;

    public ReviewableOrderReader(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /**
     * 리뷰 판정에 필요한 세 값.
     *
     * @param buyerId  소유 조건 검사용. 판매자·제3자의 요청은 403이다({@code ACC-REV-001})
     * @param sellerId {@code review.seller_id}에 못박을 값
     * @param status   {@code CONFIRMED}만 리뷰 대상이다({@code ACC-REV-002})
     */
    public record ReviewableOrder(Long orderId, Long buyerId, Long sellerId, String status) {

        public boolean isConfirmed() {
            return "CONFIRMED".equals(status);
        }
    }

    public Optional<ReviewableOrder> find(Long orderId) {
        return jdbcClient.sql("""
                SELECT o.id, o.buyer_id, l.seller_id, o.status
                  FROM `order` o
                  JOIN listing l ON l.id = o.listing_id
                 WHERE o.id = :orderId
                """)
                .param("orderId", orderId)
                .query((rs, rowNum) -> new ReviewableOrder(
                        rs.getLong("id"),
                        rs.getLong("buyer_id"),
                        rs.getLong("seller_id"),
                        rs.getString("status")))
                .optional();
    }
}
