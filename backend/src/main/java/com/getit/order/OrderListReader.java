package com.getit.order;

import com.getit.common.page.Cursor;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 주문 목록의 단일 조회. 정본은 docs/api/order-api.md §3이다.
 *
 * <p><b>한 번의 조회로 항목에 필요한 것을 전부 읽는다.</b> 주문 20건에 매물·회차·공연·결제·
 * 정산·환불·분쟁을 따로 조회하면 요청 하나에 141번 질의가 나간다. 목록은 그 비용이 그대로
 * 사용자 대기 시간이 되는 자리다.
 *
 * <p>JPA 엔티티로 매핑하지 않는 이유도 같다. {@code listing}·{@code performance}는 BE-3,
 * {@code linked_account}는 BE-1 소유라 여기서 엔티티를 만들 수 없고, 만들 수 있더라도
 * 이 조합은 어느 애그리게이트에도 속하지 않는 <b>읽기 전용 투영</b>이다.
 *
 * <p>두 목록의 차이는 {@code WHERE} 절 하나뿐이다 — 구매자는 {@code order.buyer_id},
 * 판매자는 {@code listing.seller_id}다. {@code order}에 판매자 컬럼을 중복하지 않는다는
 * ERD §3.10의 결정이 여기서 조인으로 나타난다.
 */
@Repository
public class OrderListReader {

    private static final String SELECT = """
            SELECT o.id, o.status, o.version, o.buyer_id, o.agent_id, o.price, o.quantity,
                   o.shipping_fee, o.total_amount, o.delivery_method, o.created_at,
                   l.id AS listing_id, l.seller_id, l.seat_type, l.seat_grade, l.status AS listing_status,
                   s.id AS session_id, s.starts_at,
                   p.id AS performance_id, p.title, p.poster_url, p.venue_name,
                   pay.status AS payment_status,
                   r.status AS refund_status,
                   st.status AS settlement_status,
                   st.provider_request_started_at,
                   (SELECT d.status FROM dispute d WHERE d.order_id = o.id
                    ORDER BY d.id DESC LIMIT 1) AS dispute_status
            FROM `order` o
            JOIN listing l ON l.id = o.listing_id
            JOIN performance_session s ON s.id = l.session_id
            JOIN performance p ON p.id = s.performance_id
            JOIN payment pay ON pay.id = o.payment_id
            LEFT JOIN refund r ON r.order_id = o.id
            LEFT JOIN settlement st ON st.order_id = o.id
            """;

    /**
     * 커서 술어. {@code (created_at, id)} 내림차순 정렬과 같은 축을 쓴다.
     *
     * <p>{@code created_at}만으로는 같은 시각의 두 행이 페이지 경계에서 사라지거나 겹친다.
     * {@code id}가 그 동점을 깨는 두 번째 축이다.
     */
    private static final String CURSOR = """
             AND (:cursorCreatedAt IS NULL
                  OR o.created_at < :cursorCreatedAt
                  OR (o.created_at = :cursorCreatedAt AND o.id < :cursorId))
            ORDER BY o.created_at DESC, o.id DESC
            LIMIT :limit
            """;

    private final JdbcClient jdbcClient;

    public OrderListReader(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /** 구매자 본인의 주문. 남의 주문은 애초에 결과에 들어오지 않으므로 소유 위반 오류가 없다. */
    public List<OrderListRow> findForBuyer(
            Long buyerId, List<OrderStatus> statuses, Cursor cursor, int fetchSize) {

        return query(SELECT + """
                WHERE o.buyer_id = :userId
                  AND (:noStatusFilter = TRUE OR o.status IN (:statuses))
                """ + CURSOR, buyerId, statuses, cursor, fetchSize);
    }

    /** 판매자가 이행해야 할 주문. {@code ix_listing_seller}로 좁힌 뒤 주문을 잇는다. */
    public List<OrderListRow> findForSeller(
            Long sellerId, List<OrderStatus> statuses, Cursor cursor, int fetchSize) {

        return query(SELECT + """
                WHERE l.seller_id = :userId
                  AND (:noStatusFilter = TRUE OR o.status IN (:statuses))
                """ + CURSOR, sellerId, statuses, cursor, fetchSize);
    }

    private List<OrderListRow> query(
            String sql, Long userId, List<OrderStatus> statuses, Cursor cursor, int fetchSize) {

        boolean noFilter = statuses == null || statuses.isEmpty();
        return jdbcClient.sql(sql)
                .param("userId", userId)
                .param("noStatusFilter", noFilter)
                // IN 절은 빈 목록을 허용하지 않으므로 필터가 없을 때 자리를 채운다.
                // 앞의 :noStatusFilter가 TRUE라 이 값은 평가되지 않는다.
                .param("statuses", noFilter ? List.of("") : statuses.stream().map(Enum::name).toList())
                .param("cursorCreatedAt", cursor == null ? null : Timestamp.from(cursor.createdAt()))
                .param("cursorId", cursor == null ? null : cursor.id())
                .param("limit", fetchSize)
                .query(OrderListReader::map)
                .list();
    }

    private static OrderListRow map(ResultSet rs, int rowNum) throws SQLException {
        return new OrderListRow(
                rs.getLong("id"),
                OrderStatus.valueOf(rs.getString("status")),
                rs.getInt("version"),
                rs.getLong("buyer_id"),
                rs.getObject("agent_id", Long.class),
                rs.getInt("price"),
                rs.getInt("quantity"),
                rs.getInt("shipping_fee"),
                rs.getInt("total_amount"),
                rs.getString("delivery_method"),
                rs.getTimestamp("created_at").toInstant(),
                rs.getLong("listing_id"),
                rs.getLong("seller_id"),
                rs.getString("seat_type"),
                rs.getString("seat_grade"),
                rs.getString("listing_status"),
                rs.getLong("session_id"),
                rs.getTimestamp("starts_at").toInstant(),
                rs.getLong("performance_id"),
                rs.getString("title"),
                rs.getString("poster_url"),
                rs.getString("venue_name"),
                rs.getString("payment_status"),
                rs.getString("refund_status"),
                rs.getString("settlement_status"),
                rs.getTimestamp("provider_request_started_at") != null,
                rs.getString("dispute_status"));
    }

    /**
     * 목록 항목 하나의 원시 값.
     *
     * @param settlementTransferStarted 정산 이체가 이미 발행됐는지. 확정된 주문에 분쟁을 열 수
     *                                  있는지가 여기에 달렸다({@code ESCROW-STATE-006})
     */
    public record OrderListRow(
            Long id,
            OrderStatus status,
            int version,
            Long buyerId,
            Long agentId,
            int price,
            int quantity,
            int shippingFee,
            int totalAmount,
            String deliveryMethod,
            Instant createdAt,
            Long listingId,
            Long sellerId,
            String seatType,
            String seatGrade,
            String listingStatus,
            Long sessionId,
            Instant sessionStartsAt,
            Long performanceId,
            String performanceTitle,
            String posterUrl,
            String venueName,
            String paymentStatus,
            String refundStatus,
            String settlementStatus,
            boolean settlementTransferStarted,
            String disputeStatus) {
    }
}
