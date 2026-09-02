package com.getit.performance;

import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.getit.TestcontainersConfiguration;
import com.getit.performance.PerformanceCursorCodec.PerformanceCursor;
import com.getit.performance.PerformanceCursorCodec.SessionCursor;
import java.time.Instant;
import java.time.LocalDate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;

/** 공연 목록·좌석등급·회차 공개 조회 계약. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class PerformanceCatalogApiTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcClient jdbcClient;

    @Autowired
    private PerformanceCursorCodec cursorCodec;

    @BeforeEach
    void setUp() {
        jdbcClient.sql("DELETE FROM performance_session").update();
        jdbcClient.sql("DELETE FROM performance").update();
    }

    @Test
    @DisplayName("공연 목록은 기간 겹침을 필터링하고 시작일과 id 순으로 커서 페이지를 만든다")
    void searchesCatalogWithCursor() throws Exception {
        insertPerformance(102, "레미제라블 앙코르", "뮤지컬", "예술의전당",
                "2026-10-05", "2026-10-20", false, "{}");
        insertPerformance(101, "레미제라블 내한공연", "뮤지컬", "블루스퀘어",
                "2026-09-01", "2026-09-30", false, "{}");
        insertPerformance(103, "다른 공연", "연극", "대학로",
                "2026-11-01", "2026-11-30", false, "{}");

        mockMvc.perform(get("/api/performances")
                        .param("q", "레미제라블")
                        .param("genre", "뮤지컬")
                        .param("startsFrom", "2026-09-15")
                        .param("startsTo", "2026-10-10")
                        .param("limit", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(101))
                .andExpect(jsonPath("$.items[0].kopisId").doesNotExist())
                .andExpect(jsonPath("$.nextCursor", notNullValue()))
                .andExpect(jsonPath("$.hasNext").value(true));

        String cursor = cursorCodec.encode(new PerformanceCursor(LocalDate.parse("2026-09-01"), 101));
        mockMvc.perform(get("/api/performances")
                        .param("q", "레미제라블")
                        .param("cursor", cursor)
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(102))
                .andExpect(jsonPath("$.nextCursor").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.hasNext").value(false));
    }

    @Test
    @DisplayName("목록의 잘못된 값은 422, 알 수 없는 파라미터와 커서는 400이다")
    void validatesCatalogQuery() throws Exception {
        mockMvc.perform(get("/api/performances").param("q", ""))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("q"));
        mockMvc.perform(get("/api/performances").param("startsFrom", "2026/09/01"))
                .andExpect(status().isUnprocessableContent());
        mockMvc.perform(get("/api/performances")
                        .param("startsFrom", "2026-10-01")
                        .param("startsTo", "2026-09-01"))
                .andExpect(status().isUnprocessableContent());
        mockMvc.perform(get("/api/performances").param("limit", "101"))
                .andExpect(status().isUnprocessableContent());
        mockMvc.perform(get("/api/performances").param("unknown", "value"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MALFORMED_REQUEST"));
        mockMvc.perform(get("/api/performances").param("cursor", "not-a-cursor"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MALFORMED_REQUEST"));
    }

    @Test
    @DisplayName("좌석 등급은 정가 내림차순, 동액이면 이름 오름차순으로 반환한다")
    void returnsSeatGrades() throws Exception {
        insertPerformance(201, "등급 공연", "뮤지컬", "공연장",
                "2026-09-01", "2026-09-30", true,
                "{\"S\": 88000, \"VIP\": 132000, \"R\": 88000}");

        mockMvc.perform(get("/api/performances/201/seat-grades"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.seatGradeParsed").value(true))
                .andExpect(jsonPath("$.faceValueInputRequired").value(false))
                .andExpect(jsonPath("$.grades[0].name").value("VIP"))
                .andExpect(jsonPath("$.grades[1].name").value("R"))
                .andExpect(jsonPath("$.grades[2].name").value("S"));
    }

    @Test
    @DisplayName("파싱 실패 공연의 좌석 등급은 빈 배열이고 직접 입력이 필요하다")
    void returnsEmptySeatGradesWhenUnparsed() throws Exception {
        insertPerformance(202, "직접 입력 공연", null, null,
                "2026-09-01", "2026-09-30", false, "{}");

        mockMvc.perform(get("/api/performances/202/seat-grades"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.seatGradeParsed").value(false))
                .andExpect(jsonPath("$.faceValueInputRequired").value(true))
                .andExpect(jsonPath("$.grades").isEmpty());
    }

    @Test
    @DisplayName("회차는 시작시각과 id 순이며 upcomingOnly는 미래 회차만 남긴다")
    void returnsUpcomingSessionsWithCursor() throws Exception {
        insertPerformance(301, "회차 공연", null, null,
                "2099-01-01", "2099-12-31", false, "{}");
        long pastId = insertSession(301, "2000-01-01 10:00:00");
        long firstFutureId = insertSession(301, "2099-09-15 10:30:00");
        long secondFutureId = insertSession(301, "2099-09-16 10:30:00");

        mockMvc.perform(get("/api/performances/301/sessions")
                        .param("upcomingOnly", "true")
                        .param("limit", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(firstFutureId))
                .andExpect(jsonPath("$.items[0].startsAt").value("2099-09-15T19:30:00+09:00"))
                .andExpect(jsonPath("$.nextCursor", notNullValue()))
                .andExpect(jsonPath("$.hasNext").value(true));

        String cursor = cursorCodec.encode(new SessionCursor(
                Instant.parse("2099-09-15T10:30:00Z"), firstFutureId));
        mockMvc.perform(get("/api/performances/301/sessions")
                        .param("upcomingOnly", "true")
                        .param("cursor", cursor))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(secondFutureId))
                .andExpect(jsonPath("$.hasNext").value(false));

        mockMvc.perform(get("/api/performances/301/sessions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(pastId));
    }

    @Test
    @DisplayName("회차 조회는 없는 공연과 잘못된 boolean을 구분한다")
    void validatesSessionQuery() throws Exception {
        mockMvc.perform(get("/api/performances/999/sessions"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PERFORMANCE_NOT_FOUND"));
        mockMvc.perform(get("/api/performances/999/sessions").param("upcomingOnly", "yes"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("upcomingOnly"));
    }

    private void insertPerformance(
            long id,
            String title,
            String genre,
            String venueName,
            String startsOn,
            String endsOn,
            boolean parsed,
            String prices) {
        jdbcClient.sql("""
                INSERT INTO performance (
                    id, kopis_id, title, genre, venue_name, poster_url,
                    starts_on, ends_on, seat_grade_parsed, seat_grade_prices,
                    created_at, updated_at)
                VALUES (
                    :id, :kopisId, :title, :genre, :venueName, NULL,
                    :startsOn, :endsOn, :parsed, :prices,
                    NOW(6), NOW(6))
                """)
                .param("id", id)
                .param("kopisId", "PF" + id)
                .param("title", title)
                .param("genre", genre)
                .param("venueName", venueName)
                .param("startsOn", startsOn)
                .param("endsOn", endsOn)
                .param("parsed", parsed)
                .param("prices", prices)
                .update();
    }

    private long insertSession(long performanceId, String startsAt) {
        jdbcClient.sql("""
                INSERT INTO performance_session (performance_id, starts_at, created_at)
                VALUES (:performanceId, :startsAt, NOW(6))
                """)
                .param("performanceId", performanceId)
                .param("startsAt", startsAt)
                .update();
        return jdbcClient.sql("SELECT LAST_INSERT_ID()")
                .query(Long.class)
                .single();
    }
}
