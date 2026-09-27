package com.getit.dispute;

import com.getit.common.page.Cursor;
import com.getit.common.time.Kst;
import com.getit.common.time.Utc;
import com.getit.dispute.dto.MyDisputeItem;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 구매자 본인의 분쟁 목록(ESCROW-DISPUTE-008). 정본은 docs/api/order-api.md의 {@code GET /api/disputes}다.
 *
 * <p>한 번의 조회로 끝낸다. 예전에는 구매자의 주문을 전부 읽은 뒤 그 id로 {@code IN (...)}을 걸어,
 * 분쟁이 한 건뿐이어도 주문 수만큼 행을 올렸다.
 *
 * <p>공연명·회차 시작 시각도 같은 조회에서 조인으로 읽는다. 목록이 "주문 9107"만 보여 주던 것을
 * 고치려고 항목마다 매물·회차·공연을 따로 읽으면 20건 한 페이지에 질의가 60번 더 나간다.
 * {@code seller_id}와 마찬가지로 {@code session_id}도 {@code order}가 아니라 {@code listing}에 있다.
 *
 * <p>정렬은 최신 접수순({@code created_at DESC, id DESC})이다. 관리자 큐({@link AdminDisputeQueueReader})는
 * 오래 기다린 것부터라 방향이 반대다. 커서는 같은 두 축을 쓴다.
 */
@Repository
public class MyDisputeReader {

    private final JdbcClient jdbcClient;

    public MyDisputeReader(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public List<Row> findMine(long buyerId, Cursor cursor, int fetchSize) {
        return jdbcClient.sql("""
                        SELECT d.id, d.order_id, d.reason, d.status, d.resolution, d.created_at,
                               p.title, s.starts_at
                        FROM dispute d
                        JOIN `order` o ON o.id = d.order_id
                        JOIN listing l ON l.id = o.listing_id
                        JOIN performance_session s ON s.id = l.session_id
                        JOIN performance p ON p.id = s.performance_id
                        WHERE o.buyer_id = :buyerId
                          AND (:cursorCreatedAt IS NULL
                               OR d.created_at < :cursorCreatedAt
                               OR (d.created_at = :cursorCreatedAt AND d.id < :cursorId))
                        ORDER BY d.created_at DESC, d.id DESC
                        LIMIT :limit
                        """)
                .param("buyerId", buyerId)
                .param("cursorCreatedAt", cursor == null ? null : Utc.toDb(cursor.createdAt()))
                .param("cursorId", cursor == null ? null : cursor.id())
                .param("limit", fetchSize)
                .query(MyDisputeReader::map)
                .list();
    }

    private static Row map(ResultSet rs, int rowNum) throws SQLException {
        String resolution = rs.getString("resolution");
        return new Row(
                rs.getLong("id"),
                rs.getLong("order_id"),
                DisputeReason.valueOf(rs.getString("reason")),
                DisputeStatus.valueOf(rs.getString("status")),
                resolution == null ? null : DisputeResolution.valueOf(resolution),
                Utc.fromDb(rs, "created_at"),
                rs.getString("title"),
                Utc.fromDb(rs, "starts_at"));
    }

    public record Row(long id, long orderId, DisputeReason reason, DisputeStatus status,
                      DisputeResolution resolution, Instant createdAt,
                      String performanceTitle, Instant sessionStartsAt) {
        MyDisputeItem toItem() {
            return new MyDisputeItem(id, orderId, reason, status, resolution, Kst.at(createdAt),
                    performanceTitle, Kst.at(sessionStartsAt));
        }
    }
}
