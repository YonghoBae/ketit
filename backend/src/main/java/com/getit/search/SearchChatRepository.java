package com.getit.search;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 모델이 돌려준 문자열을 저장된 값과 대조한다({@code SRCH-BOT-007}). 검색 자체는 여기서 하지 않는다 —
 * 그건 {@link SearchService}가 수동 필터와 같은 경로로 한다({@code SRCH-BOT-008}).
 */
@Repository
public class SearchChatRepository {

    private final JdbcClient jdbc;

    public SearchChatRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** 공연명으로 지목된 문자열이 공연 제목·공연장명·출연진에 부분 일치하는지. 검색어 술어(SRCH-FLT-009)와 같은 LIKE·이스케이프다. */
    boolean performanceExists(String performanceQuery) {
        Integer count = jdbc.sql("SELECT COUNT(*) FROM performance WHERE title LIKE :q ESCAPE '!' OR venue_name LIKE :q ESCAPE '!' OR cast_names LIKE :q ESCAPE '!'")
                .param("q", "%" + escape(performanceQuery) + "%")
                .query(Integer.class)
                .single();
        return count > 0;
    }

    /** 현재 유통 중인 매물에 실제로 존재하는 등급만 돌려준다. 검색과 같은 대소문자 구분 비교다. */
    Set<String> existingSeatGrades(List<String> grades) {
        if (grades.isEmpty()) {
            return Set.of();
        }
        return Set.copyOf(jdbc.sql("""
                        SELECT DISTINCT seat_grade FROM listing
                        WHERE status = 'AVAILABLE' AND deleted_at IS NULL
                          AND seat_grade COLLATE utf8mb4_0900_bin IN (:grades)
                        """)
                .param("grades", grades)
                .query(String.class)
                .list());
    }

    /** 현재 유통 중인 매물에 실제로 있는 구역만 돌려준다. 검색과 같은 대소문자 구분 비교다. */
    Set<String> existingZones(List<String> zones) {
        if (zones.isEmpty()) {
            return Set.of();
        }
        return Set.copyOf(jdbc.sql("""
                        SELECT DISTINCT zone FROM listing
                        WHERE status = 'AVAILABLE' AND deleted_at IS NULL
                          AND zone COLLATE utf8mb4_0900_bin IN (:zones)
                        """)
                .param("zones", zones)
                .query(String.class)
                .list());
    }

    /**
     * 요청한 공연 일시 조건에 맞는 회차가 하나라도 저장돼 있는지. 날짜는 {@code Asia/Seoul} 기준이며 시간대 경계는
     * 검색과 같다(search-api.md §7 — MORNING [00,12), AFTERNOON [12,18), EVENING [18,24)).
     */
    boolean sessionExists(LocalDate dateFrom, LocalDate dateTo, String time) {
        StringBuilder sql = new StringBuilder("""
                SELECT COUNT(*) FROM performance_session s
                WHERE 1 = 1
                """);
        if (dateFrom != null) {
            sql.append(" AND DATE(CONVERT_TZ(s.starts_at, '+00:00', '+09:00')) >= :dateFrom");
        }
        if (dateTo != null) {
            sql.append(" AND DATE(CONVERT_TZ(s.starts_at, '+00:00', '+09:00')) <= :dateTo");
        }
        if (time != null) {
            sql.append(switch (time) {
                case "MORNING" -> " AND HOUR(CONVERT_TZ(s.starts_at, '+00:00', '+09:00')) < 12";
                case "AFTERNOON" -> " AND HOUR(CONVERT_TZ(s.starts_at, '+00:00', '+09:00')) BETWEEN 12 AND 17";
                default -> " AND HOUR(CONVERT_TZ(s.starts_at, '+00:00', '+09:00')) >= 18";
            });
        }
        var query = jdbc.sql(sql.toString());
        if (dateFrom != null) {
            query.param("dateFrom", dateFrom);
        }
        if (dateTo != null) {
            query.param("dateTo", dateTo);
        }
        return query.query(Integer.class).single() > 0;
    }

    /**
     * 유통 중인 매물이 실제로 걸린 공연의 장르만 돌려준다({@code SRCH-FLT-010}). 검색과 같은 대소문자 구분
     * 완전 일치이며, {@code performance.genre}가 비어 있는 공연은 어느 장르에도 해당하지 않는다.
     */
    Set<String> existingGenres(List<String> genres) {
        if (genres.isEmpty()) {
            return Set.of();
        }
        return Set.copyOf(jdbc.sql("""
                        SELECT DISTINCT p.genre FROM listing l
                        JOIN performance_session s ON s.id = l.session_id
                        JOIN performance p ON p.id = s.performance_id
                        WHERE l.status = 'AVAILABLE' AND l.deleted_at IS NULL
                          AND p.genre COLLATE utf8mb4_0900_bin IN (:genres)
                        """)
                .param("genres", genres)
                .query(String.class)
                .list());
    }

    /**
     * 프롬프트에 넣을 현재 카탈로그. **조회할 수 있는 값은 다 넣는다.**
     *
     * <p>슬롯 열여섯 중 enum으로 못박은 것은 시간대·좌석유형·거래방식뿐이고, 장르·등급·구역은
     * KOPIS와 판매자가 넣는 자유 문자열이다(`SRCH-FLT-008`·`SRCH-FLT-010`). 모델이 어떤 값이
     * 실재하는지 모르면 사용자가 쓴 말을 그대로 내놓고, 서버는 정확 일치로 대조하므로 그 조건이
     * 통째로 빠진다 — `콘서트`(실제 값은 `대중음악`), `클래식`(`서양음악(클래식)`), `국악`
     * (`한국음악(국악)`)이 모두 0건이 되고 있었다. 사용자 어휘를 저장된 어휘로 옮기는 단계가
     * 파이프라인에 없었던 것이고, 그 일은 값 목록을 본 모델이 가장 잘한다.
     *
     * <p>목록은 매물이 실제로 걸린 값만 담는다. 등록되지 않은 값을 후보로 주면 모델이 그것을
     * 고르고 결과는 다시 0건이 된다.
     */
    Catalog catalog() {
        return new Catalog(
                jdbc.sql("""
                        SELECT DISTINCT p.genre FROM listing l
                        JOIN performance_session s ON s.id = l.session_id
                        JOIN performance p ON p.id = s.performance_id
                        WHERE l.status = 'AVAILABLE' AND l.deleted_at IS NULL AND p.genre IS NOT NULL
                        ORDER BY p.genre
                        """).query(String.class).list(),
                jdbc.sql("""
                        SELECT DISTINCT seat_grade FROM listing
                        WHERE status = 'AVAILABLE' AND deleted_at IS NULL AND seat_grade IS NOT NULL
                        ORDER BY seat_grade
                        """).query(String.class).list(),
                jdbc.sql("""
                        SELECT DISTINCT zone FROM listing
                        WHERE status = 'AVAILABLE' AND deleted_at IS NULL AND zone IS NOT NULL
                        ORDER BY zone
                        """).query(String.class).list(),
                jdbc.sql("""
                        SELECT DISTINCT floor FROM listing
                        WHERE status = 'AVAILABLE' AND deleted_at IS NULL AND floor IS NOT NULL
                        ORDER BY floor
                        """).query(Integer.class).list(),
                jdbc.sql("""
                        SELECT MIN(DATE(CONVERT_TZ(s.starts_at, '+00:00', '+09:00'))) FROM performance_session s
                        JOIN listing l ON l.session_id = s.id
                        WHERE l.status = 'AVAILABLE' AND l.deleted_at IS NULL
                        """).query(java.time.LocalDate.class).optional().orElse(null),
                jdbc.sql("""
                        SELECT MAX(DATE(CONVERT_TZ(s.starts_at, '+00:00', '+09:00'))) FROM performance_session s
                        JOIN listing l ON l.session_id = s.id
                        WHERE l.status = 'AVAILABLE' AND l.deleted_at IS NULL
                        """).query(java.time.LocalDate.class).optional().orElse(null));
    }

    /** 프롬프트에 넣는 값 목록과 회차 범위. 거래방식·시간대·좌석유형은 enum이라 담지 않는다. */
    record Catalog(List<String> genres, List<String> seatGrades, List<String> zones, List<Integer> floors,
            java.time.LocalDate firstSession, java.time.LocalDate lastSession) {
    }

    /** 유통 중인 매물이 실제로 제시하는 거래방식만 돌려준다. {@code listing.delivery}는 JSON 배열이다. */
    Set<String> existingDeliveryMethods(List<String> methods) {
        Set<String> existing = new java.util.HashSet<>();
        for (String method : methods) {
            Integer count = jdbc.sql("""
                            SELECT COUNT(*) FROM listing
                            WHERE status = 'AVAILABLE' AND deleted_at IS NULL
                              AND JSON_CONTAINS(delivery, JSON_QUOTE(:method))
                            """)
                    .param("method", method)
                    .query(Integer.class)
                    .single();
            if (count > 0) {
                existing.add(method);
            }
        }
        return existing;
    }

    private static String escape(String raw) {
        return raw.replace("!", "!!").replace("%", "!%").replace("_", "!_");
    }
}
