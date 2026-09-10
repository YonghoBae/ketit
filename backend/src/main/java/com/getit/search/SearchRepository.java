package com.getit.search;

import com.getit.common.time.Kst;
import com.getit.common.time.Utc;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/** 공개 컬럼만 투영한다. 검색·집계는 동일한 WHERE 생성기를 사용한다. */
@Repository
public class SearchRepository {
    enum Facet { DATETIME, SEAT, FLOOR, ZONE, QUANTITY, DELIVERY, GENRE }

    record Bucket(Object value, String qualifier, long count) {
    }

    record Hit(SearchResponse.Listing listing, BigDecimal reviewScore) {
    }

    private static final String FROM = """
             FROM listing l
             JOIN performance_session s ON s.id = l.session_id
             JOIN performance p ON p.id = s.performance_id
            """;
    // 시각대는 애플리케이션이 해석해 오프셋으로 바인딩한다. DB 세션 타임존에 의존하지 않는다.
    private static final String LOCAL_START = "TIMESTAMPADD(SECOND, :kstOffset, s.starts_at)";
    private static final String TIME_SLOT = "CASE WHEN HOUR(" + LOCAL_START + ") < 12 THEN 'MORNING' "
            + "WHEN HOUR(" + LOCAL_START + ") < 18 THEN 'AFTERNOON' ELSE 'EVENING' END";
    private static final String PRICE = """
            CASE WHEN l.type = 'NORMAL' THEN l.price ELSE
              CASE WHEN d.step_interval_min <= 0 OR d.step_amount <= 0
                THEN GREATEST(d.start_price, d.floor_price)
                WHEN :now <= d.started_at THEN d.start_price
                ELSE GREATEST(d.floor_price, d.start_price - d.step_amount *
                  FLOOR(TIMESTAMPDIFF(MICROSECOND, d.started_at, :now)
                    / (CAST(d.step_interval_min AS DECIMAL(20,0)) * 60000000))) END
            END
            """;

    private final JdbcClient jdbc;
    private final ObjectMapper mapper;

    public SearchRepository(JdbcClient jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    List<Hit> search(SearchFilters filters, SearchCursorCodec.Cursor cursor, int limit, Instant now) {
        Conditions c = conditions(filters, null, now);
        String sql = """
                SELECT result.* FROM (
                SELECT l.id, l.type, p.id AS performance_id, p.title, p.genre, l.session_id, s.starts_at,
                  p.venue_name, l.seat_type, l.seat_grade, l.floor, l.zone, l.row_no, l.quantity,
                  l.seller_attested_adjacent, l.delivery, l.face_value, l.negotiable, l.status,
                  l.version, l.created_at, u.review_score,
                """ + PRICE + " AS unit_price " + FROM
                + " JOIN `user` u ON u.id = l.seller_id LEFT JOIN listing_dutch d ON d.listing_id = l.id "
                + c.sql() + ") result WHERE 1 = 1 ";
        c.params().put("now", Utc.toDb(now));
        if (cursor != null) {
            sql += """
                     AND (unit_price > :cursorPrice OR (unit_price = :cursorPrice AND
                       (COALESCE(review_score, -1) < :cursorScore OR
                        (COALESCE(review_score, -1) = :cursorScore AND id > :cursorId))))
                    """;
            c.params().put("cursorPrice", cursor.unitPrice());
            c.params().put("cursorScore", cursor.reviewScore() == null ? BigDecimal.valueOf(-1) : cursor.reviewScore());
            c.params().put("cursorId", cursor.id());
        }
        sql += " ORDER BY unit_price ASC, review_score DESC, id ASC LIMIT :pageSize";
        c.params().put("pageSize", limit + 1);
        return jdbc.sql(sql).params(c.params()).query((rs, rowNum) -> new Hit(listing(rs), rs.getBigDecimal("review_score"))).list();
    }

    Map<Facet, List<Bucket>> aggregate(SearchFilters filters, Instant now) {
        Map<Facet, List<Bucket>> result = new LinkedHashMap<>();
        for (Facet facet : Facet.values()) {
            if (facet != Facet.FLOOR || !filters.standingOnly()) {
                result.put(facet, aggregate(filters, facet, now));
            }
        }
        return result;
    }

    private List<Bucket> aggregate(SearchFilters filters, Facet facet, Instant now) {
        Conditions c = conditions(filters, facet, now);
        String value = switch (facet) {
            case DATETIME -> "DATE(" + LOCAL_START + ")";
            case SEAT -> "l.seat_grade COLLATE utf8mb4_0900_bin";
            case FLOOR -> "l.floor";
            case ZONE -> "l.zone COLLATE utf8mb4_0900_bin";
            case QUANTITY -> "l.quantity";
            case DELIVERY -> "delivery_option.value";
            case GENRE -> "p.genre COLLATE utf8mb4_0900_bin";
        };
        String qualifier = switch (facet) {
            case DATETIME -> TIME_SLOT;
            case SEAT -> "l.seat_type";
            default -> "'ALL'";
        };
        String join = facet == Facet.DELIVERY
                ? " JOIN JSON_TABLE(l.delivery, '$[*]' COLUMNS (value VARCHAR(20) PATH '$')) delivery_option " : "";
        String sql = "SELECT " + value + " AS value, " + qualifier + " AS qualifier, COUNT(DISTINCT l.id) AS count "
                + FROM + join + c.sql() + " AND " + value + " IS NOT NULL GROUP BY value, qualifier ORDER BY value, qualifier";
        return jdbc.sql(sql).params(c.params()).query((rs, rowNum) -> new Bucket(
                switch (facet) {
                    case DATETIME -> rs.getObject("value", LocalDate.class);
                    case FLOOR, QUANTITY -> rs.getInt("value");
                    default -> rs.getString("value");
                }, rs.getString("qualifier"), rs.getLong("count"))).list();
    }

    private Conditions conditions(SearchFilters f, Facet excluded, Instant now) {
        List<String> predicates = new ArrayList<>(List.of("l.status = 'AVAILABLE'", "l.deleted_at IS NULL"));
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("kstOffset", Kst.ZONE.getRules().getOffset(now).getTotalSeconds());
        if (excluded != Facet.DATETIME) {
            if (f.dateFrom() != null) {
                predicates.add("s.starts_at >= :dateFrom");
                params.put("dateFrom", Utc.toDb(f.dateFrom().atStartOfDay(Kst.ZONE).toInstant()));
            }
            if (f.dateTo() != null) {
                predicates.add("s.starts_at < :dateToExclusive");
                params.put("dateToExclusive", Utc.toDb(f.dateTo().plusDays(1).atStartOfDay(Kst.ZONE).toInstant()));
            }
            if (f.time() != null) {
                predicates.add("(" + TIME_SLOT + ") = :time");
                params.put("time", f.time());
            }
        }
        if (excluded != Facet.SEAT) {
            in(predicates, params, "l.seat_type", "seatTypes", f.seatTypes());
            in(predicates, params, "l.seat_grade COLLATE utf8mb4_0900_bin", "seatGrades", f.seatGrades());
        }
        if (excluded != Facet.FLOOR && !f.standingOnly()) {
            in(predicates, params, "l.floor", "floors", f.floors());
        }
        if (excluded != Facet.ZONE) {
            in(predicates, params, "l.zone COLLATE utf8mb4_0900_bin", "zones", f.zones());
        }
        if (excluded != Facet.QUANTITY && f.quantity() != null) {
            predicates.add("l.quantity = :quantity");
            params.put("quantity", f.quantity());
        }
        if (excluded != Facet.DELIVERY && !f.deliveryMethods().isEmpty()) {
            predicates.add("JSON_OVERLAPS(l.delivery, CAST(:deliveryMethods AS JSON))");
            params.put("deliveryMethods", mapper.writeValueAsString(f.deliveryMethods()));
        }
        if (excluded != Facet.GENRE) {
            // SRCH-FLT-010: 적재 문자열 완전 일치. IN이 NULL을 걸러 장르 미상 공연의 매물은 어떤 선택에도 안 걸린다.
            in(predicates, params, "p.genre COLLATE utf8mb4_0900_bin", "genres", f.genres());
        }
        if (f.adjacentOnly()) {
            predicates.add("l.seat_type = 'RESERVED' AND l.seller_attested_adjacent = TRUE");
        }
        if (f.maxFrontNumber() != null) {
            String numbers = "CASE WHEN l.seat_type = 'RESERVED' THEN l.seat_numbers ELSE l.entry_no END";
            // 상한 이하인 원소 수가 전체 길이와 같아야 한다. 빈 배열·NULL 원소도 통과시키지 않는다.
            predicates.add("JSON_LENGTH(" + numbers + ") > 0 AND (SELECT COUNT(*) FROM JSON_TABLE("
                    + numbers + ", '$[*]' COLUMNS (number BIGINT PATH '$')) n WHERE n.number <= :maxFrontNumber) = JSON_LENGTH(" + numbers + ")");
            params.put("maxFrontNumber", f.maxFrontNumber());
        }
        if (f.keyword() != null) {
            predicates.add("(p.title LIKE :keyword ESCAPE '!' OR l.description LIKE :keyword ESCAPE '!')");
            params.put("keyword", "%" + f.keyword().replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%");
        }
        return new Conditions(" WHERE " + String.join(" AND ", predicates), params);
    }

    private static void in(List<String> predicates, Map<String, Object> params, String column, String key, List<?> values) {
        if (!values.isEmpty()) {
            predicates.add(column + " IN (:" + key + ")");
            params.put(key, values);
        }
    }

    private SearchResponse.Listing listing(ResultSet rs) throws SQLException {
        boolean standing = "STANDING".equals(rs.getString("seat_type"));
        return new SearchResponse.Listing(rs.getLong("id"), rs.getString("type"), rs.getLong("performance_id"),
                rs.getString("title"), rs.getString("genre"), rs.getLong("session_id"), Kst.at(Utc.fromDb(rs, "starts_at")),
                rs.getString("venue_name"), rs.getString("seat_type"), rs.getString("seat_grade"),
                standing ? null : rs.getObject("floor", Integer.class), standing ? null : rs.getString("zone"),
                standing ? null : rs.getString("row_no"), rs.getInt("quantity"), rs.getBoolean("seller_attested_adjacent"),
                mapper.readValue(rs.getString("delivery"), new TypeReference<List<String>>() { }),
                rs.getInt("unit_price"), rs.getInt("face_value"), rs.getBoolean("negotiable"), rs.getString("status"),
                rs.getInt("version"), Kst.at(Utc.fromDb(rs, "created_at")));
    }

    private record Conditions(String sql, Map<String, Object> params) {
    }
}
