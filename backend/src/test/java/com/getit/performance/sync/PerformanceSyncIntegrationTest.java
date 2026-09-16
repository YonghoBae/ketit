package com.getit.performance.sync;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.getit.TestcontainersConfiguration;
import com.getit.common.security.JwtTokenService;
import com.getit.common.security.Role;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {
        "getit.scheduling.enabled=false",
        "getit.kopis.enabled=false",
        "getit.kopis.api-key=test-key",
        "getit.kopis.daily-call-budget=20",
        // 발견 창을 여기서 고정한다. 운영 기본값(3650일)에 기대면 아래 목이 정확한
        // 인자로 서 있어서 창 크기를 바꿀 때마다 이 테스트가 같이 깨진다.
        "getit.kopis.lookahead-days=6",
        "getit.kopis.min-request-interval=PT0S"
})
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class PerformanceSyncIntegrationTest {

    private static final LocalDate RUN_DATE = LocalDate.of(2026, 9, 2);

    @Autowired
    private PerformanceSyncService syncService;

    @Autowired
    private KopisProperties properties;

    @Autowired
    private JdbcClient jdbcClient;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtTokenService tokenService;

    @MockitoBean
    private KopisClient kopisClient;

    @BeforeEach
    void cleanUp() {
        reset(kopisClient);
        properties.setDailyCallBudget(20);
        jdbcClient.sql("DELETE FROM performance_sync_run").update();
        jdbcClient.sql("DELETE FROM performance").update();
    }

    @Test
    void upsertIsIdempotentAndRefreshesAllOwnedFields() {
        when(kopisClient.getPerformances(RUN_DATE, RUN_DATE.plusDays(6), 1, 100))
                .thenReturn(new KopisClient.Page(List.of("PF1"), false));
        when(kopisClient.getPerformance("PF1")).thenReturn(detail("PF1", "첫 제목", "VIP석 150,000원"));
        when(kopisClient.getSeatScale("FC1")).thenReturn(1200);

        SyncRunSummary first = syncService.synchronize(RUN_DATE);
        assertThat(first.createdCount()).isEqualTo(1);

        when(kopisClient.getPerformance("PF1")).thenReturn(detail("PF1", "바뀐 제목", "R석 90,000원"));
        SyncRunSummary second = syncService.synchronize(RUN_DATE);

        assertThat(second.updatedCount()).isEqualTo(1);
        assertThat(jdbcClient.sql("SELECT COUNT(*) FROM performance WHERE kopis_id = 'PF1'")
                .query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbcClient.sql("SELECT title FROM performance WHERE kopis_id = 'PF1'")
                .query(String.class).single()).isEqualTo("바뀐 제목");
        assertThat(jdbcClient.sql("SELECT seat_scale FROM performance WHERE kopis_id = 'PF1'")
                .query(Integer.class).single()).isEqualTo(1200);
        assertThat(jdbcClient.sql("SELECT seat_grade_parsed FROM performance WHERE kopis_id = 'PF1'")
                .query(Boolean.class).single()).isTrue();
    }

    @Test
    void onePersistenceFailureRollsBackOnlyThatPerformanceAndContinues() {
        when(kopisClient.getPerformances(any(), any(), anyInt(), eq(100)))
                .thenReturn(new KopisClient.Page(List.of("PF2"), false));
        when(kopisClient.getPerformance("PF2")).thenReturn(detail("PF2", "기존 제목", "R석 80,000원"));
        when(kopisClient.getSeatScale(any())).thenReturn(500);
        syncService.synchronize(RUN_DATE);

        reset(kopisClient);
        when(kopisClient.getPerformances(any(), any(), anyInt(), eq(100)))
                .thenReturn(new KopisClient.Page(List.of("PF1", "PF2", "PF3"), false));
        when(kopisClient.getPerformance("PF1")).thenReturn(detail("PF1", "첫 공연", "R석 80,000원"));
        when(kopisClient.getPerformance("PF2")).thenReturn(detail("PF2", "가".repeat(256), "R석 90,000원"));
        when(kopisClient.getPerformance("PF3")).thenReturn(detail("PF3", "세 번째 공연", "전석무료"));
        when(kopisClient.getSeatScale(any())).thenReturn(500);

        SyncRunSummary result = syncService.synchronize(RUN_DATE);

        assertThat(result.attemptedCount()).isEqualTo(3);
        assertThat(result.createdCount()).isEqualTo(2);
        assertThat(result.skippedCount()).isEqualTo(1);
        assertThat(result.failures()).containsExactly(new SyncFailure("PF2", SyncFailureReason.PERSIST_FAILED));
        assertThat(jdbcClient.sql("SELECT title FROM performance WHERE kopis_id = 'PF2'")
                .query(String.class).single()).isEqualTo("기존 제목");
        assertThat(jdbcClient.sql("SELECT seat_grade_parsed FROM performance WHERE kopis_id = 'PF3'")
                .query(Boolean.class).single()).isFalse();
        assertThat(jdbcClient.sql("SELECT seat_grade_prices FROM performance WHERE kopis_id = 'PF3'")
                .query(String.class).single()).isEqualTo("{}");
    }

    @Test
    void stopsNormallyBeforeStartingAnItemWithoutEnoughBudget() {
        properties.setDailyCallBudget(3);
        when(kopisClient.getPerformances(any(), any(), anyInt(), eq(100)))
                .thenReturn(new KopisClient.Page(List.of("PF1", "PF2"), false));
        when(kopisClient.getPerformance("PF1")).thenReturn(detail("PF1", "첫 공연", "R석 80,000원"));
        when(kopisClient.getSeatScale("FC1")).thenReturn(500);

        SyncRunSummary result = syncService.synchronize(RUN_DATE);

        assertThat(result.budgetExhausted()).isTrue();
        assertThat(result.attemptedCount()).isEqualTo(1);
        assertThat(result.skippedCount()).isZero();
        verify(kopisClient, never()).getPerformance("PF2");

        reset(kopisClient);
        when(kopisClient.getPerformances(any(), any(), anyInt(), eq(100)))
                .thenReturn(new KopisClient.Page(List.of("PF1", "PF2"), false));
        when(kopisClient.getPerformance("PF2")).thenReturn(detail("PF2", "둘째 공연", "R석 90,000원"));
        when(kopisClient.getSeatScale("FC1")).thenReturn(500);

        SyncRunSummary resumed = syncService.synchronize(RUN_DATE.plusWeeks(1));

        assertThat(resumed.budgetExhausted()).isFalse();
        assertThat(resumed.attemptedCount()).isEqualTo(1);
        assertThat(resumed.createdCount()).isEqualTo(1);
        verify(kopisClient, never()).getPerformance("PF1");
        verify(kopisClient).getPerformance("PF2");
    }

    @Test
    void adminCanReadRunsButUserCannot() throws Exception {
        when(kopisClient.getPerformances(any(), any(), anyInt(), eq(100)))
                .thenReturn(new KopisClient.Page(List.of("PF1"), false));
        when(kopisClient.getPerformance("PF1")).thenThrow(new KopisException(
                SyncFailureReason.KOPIS_CALL_FAILED, "원문은 저장하지 않는다"));
        syncService.synchronize(RUN_DATE);

        mockMvc.perform(get("/api/admin/performance-sync-runs"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/admin/performance-sync-runs")
                        .header("Authorization", "Bearer " + tokenService.issueAccessToken(1L, Role.USER)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/performance-sync-runs")
                        .header("Authorization", "Bearer " + tokenService.issueAccessToken(1L, Role.ADMIN)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].attemptedCount").value(1))
                .andExpect(jsonPath("$.items[0].skippedCount").value(1))
                .andExpect(jsonPath("$.items[0].failures[0].kopisId").value("PF1"))
                .andExpect(jsonPath("$.items[0].failures[0].reason").value("KOPIS_CALL_FAILED"))
                .andExpect(jsonPath("$.items[0].finishedAt").isNotEmpty());
    }

    private KopisClient.Detail detail(String id, String title, String priceGuidance) {
        return new KopisClient.Detail(
                id,
                title,
                LocalDate.of(2026, 9, 1),
                LocalDate.of(2026, 9, 8),
                "뮤지컬",
                "https://example.com/poster.gif",
                "공연장",
                "FC1",
                priceGuidance);
    }
}
