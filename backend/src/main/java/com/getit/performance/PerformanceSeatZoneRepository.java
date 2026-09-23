package com.getit.performance;

import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class PerformanceSeatZoneRepository {

    private final JdbcClient jdbc;

    public PerformanceSeatZoneRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<String> findNames(long performanceId) {
        return jdbc.sql("""
                SELECT name FROM performance_seat_zone
                WHERE performance_id = :performanceId
                ORDER BY display_order ASC
                """)
                .param("performanceId", performanceId)
                .query(String.class)
                .list();
    }

    public void replace(long performanceId, List<String> names) {
        jdbc.sql("DELETE FROM performance_seat_zone WHERE performance_id = :performanceId")
                .param("performanceId", performanceId)
                .update();
        for (int index = 0; index < names.size(); index++) {
            jdbc.sql("INSERT INTO performance_seat_zone (performance_id, name, display_order) VALUES (:performanceId, :name, :displayOrder)")
                    .param("performanceId", performanceId)
                .param("name", names.get(index))
                .param("displayOrder", index)
                    .update();
        }
    }
}
