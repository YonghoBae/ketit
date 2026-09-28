package com.getit.dispute;

import com.getit.common.page.Cursor;
import com.getit.common.time.Utc;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 관리자 심사 큐의 단일 조회. 정본은 docs/api/order-api.md §4다.
 *
 * <p><b>한 번의 조회로 항목에 필요한 것을 전부 읽는다.</b> 분쟁마다 증빙·주문·매물·회차·정산·
 * 환불을 따로 읽으면 20건짜리 한 페이지에 121번 질의가 나간다. {@link com.getit.order.OrderListReader}가
 * 같은 이유로 같은 모양을 하고 있다.
 *
 * <p>JPA로 매핑하지 않는 이유도 같다. {@code listing}·{@code performance_session}은 BE-3 소유라
 * 여기서 엔티티를 만들 수 없고, 만들 수 있더라도 이 조합은 어느 애그리게이트에도 속하지 않는
 * <b>읽기 전용 투영</b>이다.
 *
 * <p>{@code seller_id}가 {@code order}가 아니라 {@code listing}에 있어 조인이 하나 더 붙는다.
 * 판매자 컬럼을 {@code order}에 중복하지 않는다는 ERD §3.10의 결정이 여기서 드러난다.
 *
 * <p>공연명과 두 당사자의 닉네임도 같은 조회에서 읽는다. 목록 카드가 {@code 분쟁 1 · 주문 4},
 * {@code 구매자 13 · 판매자 3}처럼 번호만 보여 관리자가 어느 거래인지 알 수 없었다(2026-09-28).
 * 번호는 그대로 남긴다 — 판정·조회 경로가 번호로 움직인다.
 */
@Repository
public class AdminDisputeQueueReader {

    /**
     * 증빙 개수는 상관 서브쿼리 두 개로 센다.
     *
     * <p>{@code dispute_evidence}를 조인해서 세면 분쟁 하나가 증빙 수만큼 복제되어 나오고,
     * 그 상태로 커서 {@code LIMIT}을 걸면 페이지 크기가 증빙 개수에 따라 달라진다.
     */
    private static final String SELECT = """
            SELECT d.id, d.order_id, d.reason, d.status, d.resolution, d.version, d.created_at,
                   o.status AS order_status, o.version AS order_version, o.buyer_id,
                   o.total_amount, o.delivery_method,
                   l.seller_id,
                   s.starts_at,
                   p.title AS performance_title,
                   ub.nickname AS buyer_nickname, us.nickname AS seller_nickname,
                   st.status AS settlement_status,
                   r.status AS refund_status,
                   (SELECT COUNT(*) FROM dispute_evidence e
                     WHERE e.dispute_id = d.id AND e.mime_type LIKE 'image/%') AS image_count,
                   (SELECT COUNT(*) FROM dispute_evidence e
                     WHERE e.dispute_id = d.id AND e.mime_type LIKE 'video/%') AS video_count
            FROM dispute d
            JOIN `order` o ON o.id = d.order_id
            JOIN listing l ON l.id = o.listing_id
            JOIN performance_session s ON s.id = l.session_id
            JOIN performance p ON p.id = s.performance_id
            JOIN `user` ub ON ub.id = o.buyer_id
            JOIN `user` us ON us.id = l.seller_id
            LEFT JOIN settlement st ON st.order_id = d.order_id
            LEFT JOIN refund r ON r.order_id = d.order_id
            WHERE d.status IN (:statuses)
              AND (:reason IS NULL OR d.reason = :reason)
            """;

    /**
     * 커서 술어. 정렬과 <b>같은 축</b>({@code created_at, id})을 오름차순으로 쓴다.
     *
     * <p>{@code created_at}만으로는 같은 시각의 두 분쟁이 페이지 경계에서 사라지거나 겹친다.
     * {@code id}가 그 동점을 깨는 두 번째 축이다.
     */
    private static final String CURSOR = """
             AND (:cursorCreatedAt IS NULL
                  OR d.created_at > :cursorCreatedAt
                  OR (d.created_at = :cursorCreatedAt AND d.id > :cursorId))
            """;

    /** 오래 기다린 것이 먼저다. {@code ix_dispute_status (status, created_at)}가 이 순서를 받친다. */
    private static final String ORDER = " ORDER BY d.created_at ASC, d.id ASC LIMIT :limit";

    private final JdbcClient jdbcClient;

    public AdminDisputeQueueReader(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public List<QueueRow> findQueue(
            List<DisputeStatus> statuses, DisputeReason reason, Cursor cursor, int fetchSize) {

        return jdbcClient.sql(SELECT + CURSOR + ORDER)
                .param("statuses", statuses.stream().map(Enum::name).toList())
                .param("reason", reason == null ? null : reason.name())
                .param("cursorCreatedAt", cursor == null ? null : Utc.toDb(cursor.createdAt()))
                .param("cursorId", cursor == null ? null : cursor.id())
                .param("limit", fetchSize)
                .query(AdminDisputeQueueReader::map)
                .list();
    }

    private static QueueRow map(ResultSet rs, int rowNum) throws SQLException {
        return new QueueRow(
                rs.getLong("id"),
                rs.getLong("order_id"),
                DisputeReason.valueOf(rs.getString("reason")),
                DisputeStatus.valueOf(rs.getString("status")),
                enumOrNull(rs.getString("resolution")),
                rs.getInt("version"),
                rs.getString("order_status"),
                rs.getInt("order_version"),
                rs.getLong("buyer_id"),
                rs.getString("buyer_nickname"),
                rs.getLong("seller_id"),
                rs.getString("seller_nickname"),
                rs.getInt("total_amount"),
                rs.getString("delivery_method"),
                rs.getString("performance_title"),
                Utc.fromDb(rs, "starts_at"),
                rs.getString("settlement_status"),
                rs.getString("refund_status"),
                rs.getInt("image_count"),
                rs.getInt("video_count"),
                Utc.fromDb(rs, "created_at"));
    }

    private static DisputeResolution enumOrNull(String raw) {
        return raw == null ? null : DisputeResolution.valueOf(raw);
    }

    /**
     * 큐 한 줄. 응답 DTO가 아니라 조회 투영이다.
     *
     * <p>{@code settlementState}·{@code refundState}는 {@code LEFT JOIN}이라 없으면 {@code null}이다.
     * "정산 행이 아직 없다"와 "정산이 실패했다"는 다른 상태이므로 빈 문자열로 뭉개지 않는다.
     */
    public record QueueRow(
            Long disputeId,
            Long orderId,
            DisputeReason reason,
            DisputeStatus status,
            DisputeResolution resolution,
            int version,
            String orderStatus,
            int orderVersion,
            Long buyerId,
            String buyerNickname,
            Long sellerId,
            String sellerNickname,
            int totalAmount,
            String deliveryMethod,
            String performanceTitle,
            Instant sessionStartsAt,
            String settlementState,
            String refundState,
            int imageCount,
            int videoCount,
            Instant createdAt) {
    }

}
