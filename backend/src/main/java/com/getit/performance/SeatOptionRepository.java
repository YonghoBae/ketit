package com.getit.performance;

import com.getit.listing.ListingSql;
import com.getit.performance.dto.SeatOptionResponse.FloorOption;
import com.getit.performance.dto.SeatOptionResponse.ZoneOption;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 자동구매 조건으로 걸 수 있는 층·구역 후보 집계({@code AP-REG-009}).
 *
 * <p>모집단은 {@code GET /api/performances/{id}/listings}와 같다 — 그 공연의 회차에 걸린
 * 구매 가능 매물이다. 술어는 {@link ListingSql#AVAILABLE} 한 줄을 공유한다.
 *
 * <p>두 축을 <b>따로</b> 센다. 검색 필터는 등급 → 층 → 구역으로 연쇄 집계하지만
 * ({@code SRCH-OPT-004}), 에이전트는 아직 오지 않은 매물을 기다리므로 지금 매물의 조합으로
 * 선택지를 좁히면 미래 매물을 미리 배제한다.
 */
@Repository
public class SeatOptionRepository {

    private final JdbcClient jdbc;

    public SeatOptionRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** 층 후보. 값 오름차순이며 {@code floor}가 NULL인 매물은 세지 않는다. */
    public List<FloorOption> findFloors(long performanceId) {
        String sql = """
                SELECT l.floor AS value, COUNT(*) AS count
                FROM listing l
                JOIN performance_session s ON s.id = l.session_id
                WHERE s.performance_id = :performanceId
                  AND l.floor IS NOT NULL
                  AND
                """ + ListingSql.AVAILABLE + " " + """
                GROUP BY l.floor
                ORDER BY l.floor ASC
                """;
        return jdbc.sql(sql)
                .param("performanceId", performanceId)
                .query((rs, rowNum) -> new FloorOption(rs.getInt("value"), rs.getLong("count")))
                .list();
    }

    /**
     * 구역 후보. 건수 내림차순 뒤 값 오름차순이다 — 많이 올라오는 구역이 위에 있어야 고르기 쉽다.
     *
     * <p>빈 문자열은 값이 아니다. 판매자가 구역 칸을 비우면 NULL이지만, 공백만 남기는 경로가
     * 있어 함께 걸러낸다 — 후보 목록에 빈 칩이 생기면 고를 수는 있는데 아무것도 안 잡힌다.
     */
    public List<ZoneOption> findZones(long performanceId) {
        String sql = """
                SELECT l.zone AS value, COUNT(*) AS count
                FROM listing l
                JOIN performance_session s ON s.id = l.session_id
                WHERE s.performance_id = :performanceId
                  AND l.zone IS NOT NULL AND TRIM(l.zone) <> ''
                  AND
                """ + ListingSql.AVAILABLE + " " + """
                GROUP BY l.zone
                ORDER BY COUNT(*) DESC, l.zone ASC
                """;
        return jdbc.sql(sql)
                .param("performanceId", performanceId)
                .query((rs, rowNum) -> new ZoneOption(rs.getString("value"), rs.getLong("count")))
                .list();
    }
}
