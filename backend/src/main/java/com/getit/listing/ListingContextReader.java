package com.getit.listing;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * 매물 표현이 필요로 하는 <b>다른 영역의 읽기</b>를 한곳에 모은다.
 *
 * <p>{@code performance_session}은 이 영역이 쓰지만({@link SessionAcquisition}) 공연 축은
 * {@code performance}에 있고, 판매자 표시값은 {@code user}, 가격제안 파생값은
 * {@code price_offer}에 있다. 셋 다 여기서는 읽기만 하며 엔터티를 만들지 않는다 —
 * {@code price_offer}의 쓰기 소유는 {@code S15P21B105-59}이고 만들면 그 티켓과 충돌한다.
 *
 * <p>모아 두는 이유는 N+1이다. 상세 하나에 회차·판매자·제안 수를 따로 조회하면 목록 경로가
 * 그 비용을 그대로 곱해서 받는다.
 */
@Component
public class ListingContextReader {

    /** 구매자 한 명이 한 매물에 낼 수 있는 제안 총 횟수({@code OFFER-OFFER-006}). */
    private static final int MAX_OFFERS_PER_BUYER = 3;

    private final JdbcClient jdbcClient;

    public ListingContextReader(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /** 회차가 속한 공연과 시작시각. {@code listing}에 {@code performance_id} 컬럼이 없어 필요하다. */
    public Optional<SessionContext> findSession(Long sessionId) {
        return jdbcClient.sql("""
                        SELECT performance_id, starts_at FROM performance_session WHERE id = :id
                        """)
                .param("id", sessionId)
                .query((rs, n) -> new SessionContext(
                        rs.getLong("performance_id"),
                        com.getit.common.time.Utc.fromDb(rs, "starts_at")))
                .optional();
    }

    /** 상세 응답에 싣는 판매자 표시값. 후기가 없으면 평점은 {@code null}이다. */
    public Optional<SellerContext> findSeller(Long sellerId) {
        return jdbcClient.sql("SELECT nickname, review_score FROM `user` WHERE id = :id")
                .param("id", sellerId)
                .query((rs, n) -> new SellerContext(
                        rs.getString("nickname"),
                        rs.getBigDecimal("review_score")))
                .optional();
    }

    /**
     * 그 구매자가 이 매물에 이미 낸 제안 수({@code OFFER-OFFER-006}).
     *
     * <p>철회·거절된 제안도 센다. 3회 상한은 "성사되지 않은 시도"를 포함한 총량이다.
     */
    public int countOffers(Long listingId, Long buyerId) {
        Integer count = jdbcClient.sql("""
                        SELECT COUNT(*) FROM price_offer
                        WHERE listing_id = :listingId AND buyer_id = :buyerId
                        """)
                .param("listingId", listingId)
                .param("buyerId", buyerId)
                .query(Integer.class)
                .single();
        return count == null ? 0 : count;
    }

    public static int remainingOffers(int used) {
        return Math.max(MAX_OFFERS_PER_BUYER - used, 0);
    }

    /**
     * 가격제안 최소 금액({@code OFFER-OFFER-005}). {@code ceil(faceValue × 0.1 / 1000) × 1000}이다.
     *
     * <p>{@code offerAvailable}과 무관하게 계산 가능한 값이지만 제안을 낼 수 없는 매물에서는
     * 쓸 곳이 없으므로 호출자가 {@code null}로 낸다.
     */
    public static int minOfferedPrice(int faceValue) {
        // ceil(faceValue × 0.1 / 1000) × 1000 == ceil(faceValue / 10000) × 1000. 정수 나눗셈으로 부동소수점을 피한다.
        // 덧셈 전에 long으로 올려 Integer.MAX_VALUE 근처에서 넘치지 않게 한다. 결과는 최대 214,748,000이라 int에 든다.
        return (int) (((long) faceValue + 9_999L) / 10_000L * 1_000L);
    }

    public record SessionContext(Long performanceId, Instant startsAt) {
    }

    public record SellerContext(String nickname, BigDecimal reviewScore) {
    }
}
