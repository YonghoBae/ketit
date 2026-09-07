package com.getit.listing;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 매물 측 스케줄러 두 개가 쓰는 대상 선별 조회. 정본은 listing-api.md §4다.
 *
 * <p>두 조회 모두 {@code status = 'AVAILABLE' AND deleted_at IS NULL}만 본다. {@code RESERVED}·
 * {@code PAYMENT_PENDING}은 각자의 규칙대로 끝맺고 {@code AVAILABLE}로 돌아온 뒤에 집힌다
 * ({@code LIST-STATE-008}). 가격이나 마지막 실행 시각은 어디에도 쓰지 않는다
 * ({@code LIST-DUTCH-001}·{@code LIST-DUTCH-005}).
 */
@Repository
public class ListingScheduleRepository {

    private final JdbcClient jdbc;

    public ListingScheduleRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * 회차 시작 시각이 지난 {@code AVAILABLE} 매물. {@code ix_listing_recovery}를 탄다.
     * 한 틱이 다 처리하지 못하면 다음 틱이 이어서 집는다.
     */
    public List<Long> expired(Instant now, int limit) {
        return jdbc.sql("""
                        SELECT l.id
                        FROM listing l
                        JOIN performance_session s ON s.id = l.session_id
                        WHERE l.status = 'AVAILABLE' AND l.deleted_at IS NULL AND s.starts_at <= :now
                        ORDER BY l.id
                        LIMIT :limit
                        """)
                .param("now", Timestamp.from(now))
                .param("limit", limit)
                .query(Long.class)
                .list();
    }

    /**
     * 최근 70초 안에 단가가 실제로 내려간 {@code AVAILABLE} 더치 매물({@code LIST-DUTCH-004}).
     *
     * <p>비교하는 것은 하락 구간 번호가 아니라 {@code LIST-DUTCH-001} 수식으로 계산한 단가다.
     * 최저가에 닿은 뒤에는 구간 번호가 계속 늘어도 단가가 그대로이므로 대상에서 빠진다 —
     * 그 매물은 복구 스캔({@code AP-MATCH-001})이 맡는다. 회차가 지난 매물은 비활성 스케줄러가
     * 같은 틱에서 먼저 내리므로 여기서도 뺀다.
     */
    public List<Long> recentlyDropped(Instant now, int limit) {
        return jdbc.sql("""
                        SELECT l.id
                        FROM listing_dutch d
                        JOIN listing l ON l.id = d.listing_id
                        JOIN performance_session s ON s.id = l.session_id
                        WHERE l.status = 'AVAILABLE' AND l.deleted_at IS NULL
                          AND s.starts_at > :now
                          AND d.started_at <= :now
                          AND GREATEST(d.floor_price, d.start_price - d.step_amount
                                * FLOOR(TIMESTAMPDIFF(SECOND, d.started_at, :now) / (d.step_interval_min * 60)))
                            < GREATEST(d.floor_price, d.start_price - d.step_amount
                                * FLOOR(GREATEST(0, TIMESTAMPDIFF(SECOND, d.started_at, :before)) / (d.step_interval_min * 60)))
                        ORDER BY l.id
                        LIMIT :limit
                        """)
                .param("now", Timestamp.from(now))
                .param("before", Timestamp.from(now.minusSeconds(WINDOW_SECONDS)))
                .param("limit", limit)
                .query(Long.class)
                .list();
    }

    /** 주기 60초보다 일부러 긴 조회 창. 연속한 두 틱이 겹치게 해 지연된 한 칸을 잃지 않는다({@code LIST-DUTCH-005}). */
    static final long WINDOW_SECONDS = 70;
}
