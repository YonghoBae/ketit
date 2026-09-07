package com.getit.search;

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

    /** 공연명으로 지목된 문자열이 실제 공연 제목에 부분 일치하는지. 검색어 술어와 같은 LIKE·이스케이프다. */
    boolean performanceExists(String performanceQuery) {
        Integer count = jdbc.sql("SELECT COUNT(*) FROM performance WHERE title LIKE :q ESCAPE '!'")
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

    private static String escape(String raw) {
        return raw.replace("!", "!!").replace("%", "!%").replace("_", "!_");
    }
}
