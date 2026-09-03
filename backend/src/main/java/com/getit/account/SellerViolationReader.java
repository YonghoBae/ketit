package com.getit.account;

import com.getit.common.page.Cursor;
import java.time.Instant;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * 판매자 위반 기록 조회. {@code seller_violation}에 판정 관리자를 붙이려면 {@code dispute}를
 * 조인해야 해서 한 문장으로 읽는다({@code ACC-SANCT-005}).
 *
 * <p>{@code dispute}는 다른 영역의 테이블이라 이 패키지에 엔터티를 만들지 않는다. 위반 기록을
 * <b>쓰는</b> 쪽은 제재 판정({@link com.getit.contract.SellerSanctionService})이며 이 클래스는
 * 읽기만 한다.
 */
@Component
public class SellerViolationReader {

    /**
     * 위반 기록 한 줄.
     *
     * @param disputeId  근거 분쟁
     * @param resolvedBy 그 분쟁을 판정한 관리자({@code dispute.resolved_by})
     * @param suspendedUntil 임시 정지의 종료 시각. 영구 정지를 만든 기록은 {@code null}이다
     */
    public record ViolationRow(
            Long id,
            String type,
            int sequenceNo,
            Long disputeId,
            Long resolvedBy,
            Instant suspendedUntil,
            Instant createdAt) {
    }

    private final JdbcClient jdbcClient;

    public SellerViolationReader(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /**
     * 한 페이지. 정렬은 공통 커서 축인 {@code created_at DESC, id DESC}이며, 같은 판매자의
     * {@code sequence_no}는 시간순으로 증가하므로 §6이 적은 "{@code sequence_no DESC}"와 같은
     * 순서다(trade-api.md §1.3).
     *
     * @param limit 다음 페이지 판단을 위해 한 건 더 읽는 수
     */
    public List<ViolationRow> findPage(Long sellerId, Cursor cursor, int limit) {
        return jdbcClient.sql("""
                SELECT v.id, v.type, v.sequence_no, v.dispute_id, d.resolved_by,
                       v.suspended_until, v.created_at
                  FROM seller_violation v
                  JOIN dispute d ON d.id = v.dispute_id
                 WHERE v.seller_id = :sellerId
                   AND (:cursorCreatedAt IS NULL
                        OR v.created_at < :cursorCreatedAt
                        OR (v.created_at = :cursorCreatedAt AND v.id < :cursorId))
                 ORDER BY v.created_at DESC, v.id DESC
                 LIMIT :limit
                """)
                .param("sellerId", sellerId)
                .param("cursorCreatedAt", cursor == null ? null : java.sql.Timestamp.from(cursor.createdAt()))
                .param("cursorId", cursor == null ? null : cursor.id())
                .param("limit", limit)
                .query((rs, rowNum) -> new ViolationRow(
                        rs.getLong("id"),
                        rs.getString("type"),
                        rs.getInt("sequence_no"),
                        rs.getLong("dispute_id"),
                        rs.getObject("resolved_by") == null ? null : rs.getLong("resolved_by"),
                        rs.getTimestamp("suspended_until") == null
                                ? null : rs.getTimestamp("suspended_until").toInstant(),
                        rs.getTimestamp("created_at").toInstant()))
                .list();
    }
}
