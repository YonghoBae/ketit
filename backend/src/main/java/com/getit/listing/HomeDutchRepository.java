package com.getit.listing;

import com.getit.common.page.PriceCursorCodec;
import com.getit.common.time.Utc;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 홈 DUTCH 피드의 목록 projection. 정본은 listing-api.md {@code GET /api/home/dutch-listings}와 {@code LIST-DUTCH-008}이다.
 *
 * <p>적격 판정·정렬·상한을 SQL 한 번으로 끝낸다. 정렬 축의 현재가는 {@code LIST-DUTCH-001} 수식을 SQL로 옮긴 것이며
 * 검색({@code SearchRepository})과 같은 식이다 — 초 단위 경과를 간격으로 나눈 내림은 {@link ListingPricing}의 분 단위
 * 계산과 같은 값을 낸다. 응답에 실리는 가격 파생값은 같은 시각으로 {@link ListingPricing}이 다시 계산한다.
 */
@Repository
public class HomeDutchRepository {

    /** 적격 조건이 {@code started_at <= :now}를 보장하므로 시작 전 분기는 필요 없다. */
    private static final String CURRENT_UNIT_PRICE = """
            CASE WHEN d.step_interval_min <= 0 OR d.step_amount <= 0
              THEN GREATEST(d.start_price, d.floor_price)
              ELSE GREATEST(d.floor_price, d.start_price - d.step_amount *
                FLOOR(TIMESTAMPDIFF(MICROSECOND, d.started_at, :now)
                  / (CAST(d.step_interval_min AS DECIMAL(20,0)) * 60000000))) END
            """;

    private final JdbcClient jdbc;

    public HomeDutchRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * {@code unitPrice}는 SQL이 정렬에 쓴 바로 그 값이다. 응답 가격은 {@link ListingPricing}이 같은
     * 시각으로 다시 계산하지만, **커서는 이 값으로 만든다** — 정렬 키와 커서가 다른 경로로
     * 계산되면 경계에서 한 행이 건너뛰거나 두 번 실릴 수 있다.
     */
    public record Row(long listingId, long performanceId, String performanceTitle, String posterUrl, long sessionId,
            Instant sessionStartsAt, String seatType, String seatGrade, Integer floor, String zone, String rowNo,
            int quantity, int faceValue, String status, ListingDutch dutch, BigDecimal reviewScore, int unitPrice) {
    }

    /**
     * {@code type = DUTCH}, {@code AVAILABLE}, 숨김·영구 삭제 아님, 옥션 시작 이후, 회차 시작 전인 매물을
     * 현재가 오름차순 → 판매자 평점 내림차순({@code NULL} 마지막) → id 오름차순으로 {@code limit}개.
     * 정책 제재 매물은 {@code LIST-STATE-007}로 이미 {@code SUSPENDED_BY_POLICY}라 {@code seller_status}를 따로 보지 않는다.
     */
    public List<Row> findSellable(Instant now, PriceCursorCodec.Cursor cursor, int limit) {
        String sql = """
                SELECT result.* FROM (
                SELECT l.id, p.id AS performance_id, p.title, p.poster_url, s.id AS session_id, s.starts_at,
                       l.seat_type, l.seat_grade, l.floor, l.zone, l.row_no, l.quantity, l.face_value, l.status,
                       d.start_price, d.floor_price, d.step_amount, d.step_interval_min, d.started_at,
                       u.review_score,
                """ + CURRENT_UNIT_PRICE + """
                  AS unit_price
                FROM listing l
                JOIN listing_dutch d ON d.listing_id = l.id
                JOIN performance_session s ON s.id = l.session_id
                JOIN performance p ON p.id = s.performance_id
                JOIN `user` u ON u.id = l.seller_id
                WHERE l.type = 'DUTCH' AND l.status = 'AVAILABLE'
                  AND l.deleted_at IS NULL AND l.permanently_deleted_at IS NULL
                  AND d.started_at <= :now AND s.starts_at > :now
                ) result WHERE 1 = 1
                """;
        Map<String, Object> params = new HashMap<>();
        params.put("now", Utc.toDb(now));
        if (cursor != null) {
            // 검색과 같은 술어다(`SearchRepository.page`). `COALESCE(review_score, -1)`이 NULL 평점을
            // 맨 뒤로 보내는 정렬(`review_score DESC`)과 같은 자리에 놓는다.
            sql += """
                     AND (unit_price > :cursorPrice OR (unit_price = :cursorPrice AND
                       (COALESCE(review_score, -1) < :cursorScore OR
                        (COALESCE(review_score, -1) = :cursorScore AND id > :cursorId))))
                    """;
            params.put("cursorPrice", cursor.unitPrice());
            params.put("cursorScore", cursor.reviewScore() == null ? BigDecimal.valueOf(-1) : cursor.reviewScore());
            params.put("cursorId", cursor.id());
        }
        // 한 건 더 받아 다음 페이지가 있는지 본다. 그 한 건은 호출자가 잘라낸다.
        sql += " ORDER BY unit_price ASC, review_score DESC, id ASC LIMIT :pageSize";
        params.put("pageSize", limit + 1);
        return jdbc.sql(sql).params(params).query(this::map).list();
    }

    private Row map(ResultSet rs, int rowNum) throws SQLException {
        long listingId = rs.getLong("id");
        ListingDutch dutch = ListingDutch.of(listingId, rs.getInt("start_price"), rs.getInt("floor_price"),
                rs.getInt("step_amount"), rs.getInt("step_interval_min"), Utc.fromDb(rs, "started_at"));
        return new Row(listingId, rs.getLong("performance_id"), rs.getString("title"), rs.getString("poster_url"),
                rs.getLong("session_id"), Utc.fromDb(rs, "starts_at"), rs.getString("seat_type"),
                rs.getString("seat_grade"), rs.getObject("floor", Integer.class), rs.getString("zone"), rs.getString("row_no"),
                rs.getInt("quantity"), rs.getInt("face_value"), rs.getString("status"), dutch,
                rs.getBigDecimal("review_score"), rs.getInt("unit_price"));
    }
}
