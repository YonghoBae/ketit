package com.getit.listing;

import com.getit.common.error.ApiException;
import com.getit.common.time.Kst;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * 회차 확보. 정본은 performance-catalog-api.md §6과 {@code PERF-SESSION-003}이다.
 *
 * <p>회차를 만드는 엔드포인트는 존재하지 않는다. 판매자가 매물을 등록할 때 <b>같은 트랜잭션
 * 안에서</b> "없으면 생성, 있으면 재사용"으로 확보한다. 그래서 {@code performance_session}
 * 목록은 그 공연의 실제 회차 전부가 아니라 누군가 팔아 본 회차만 담는다.
 *
 * <p>유일성은 {@code ux_session_performance_starts}가 강제한다. 충돌 시 기존 행을 그대로
 * 유지하는 원자적 INSERT 이후 현재 읽기로 회차 식별자를 가져온다.
 *
 * <p>{@link JdbcClient}로 UPSERT를 실행해 중복 삽입 예외가 JPA 트랜잭션을 오염시키지 않는다.
 */
@Component
public class SessionAcquisition {

    private final JdbcClient jdbcClient;

    public SessionAcquisition(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /**
     * 회차를 확보하고 식별자를 돌려준다.
     *
     * <p>검증 순서는 §3의 3단계다 — 공연기간 밖이면 {@code SESSION_OUT_OF_PERIOD},
     * 처리 시점보다 미래가 아니면 {@code SESSION_ALREADY_STARTED}. <b>두 경우 모두 회차도
     * 매물도 만들지 않는다.</b>
     *
     * @param performanceId 대상 공연
     * @param startsAt      판매자가 지정한 회차 시작시각
     * @param now           처리 시각
     */
    public Long acquire(Long performanceId, Instant startsAt, Instant now) {
        if (startsAt == null) {
            throw ApiException.validation(java.util.List.of(new com.getit.common.error.FieldErrorItem(
                    "sessionStartsAt", "REQUIRED", "회차를 선택해 주세요.")));
        }
        Period period = findPeriod(performanceId).orElseThrow(ListingErrors::performanceNotFound);

        // 공연기간은 KOPIS가 준 날짜 구간이다. 날짜 비교이므로 KST 기준 날짜로 환산한다.
        LocalDate sessionDate = startsAt.atZone(Kst.ZONE).toLocalDate();
        if (sessionDate.isBefore(period.startsOn()) || sessionDate.isAfter(period.endsOn())) {
            throw ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "SESSION_OUT_OF_PERIOD",
                    "공연기간 밖의 회차입니다.");
        }
        // 기간 안에도 이미 지나간 날짜가 얼마든지 들어 있다. 기간 검증만으로는 어제 회차를
        // 막지 못한다(PERF-SESSION-007).
        if (!startsAt.isAfter(now)) {
            throw ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "SESSION_ALREADY_STARTED",
                    "이미 시작한 회차입니다.");
        }

        return insertSession(performanceId, startsAt, now);
    }

    private Optional<Period> findPeriod(Long performanceId) {
        return jdbcClient.sql("SELECT starts_on, ends_on FROM performance WHERE id = :id")
                .param("id", performanceId)
                .query((rs, n) -> new Period(
                        rs.getObject("starts_on", LocalDate.class),
                        rs.getObject("ends_on", LocalDate.class)))
                .optional();
    }

    private Optional<Long> findSession(Long performanceId, Instant startsAt) {
        return jdbcClient.sql("""
                        SELECT id FROM performance_session
                        WHERE performance_id = :performanceId AND starts_at = :startsAt FOR UPDATE
                        """)
                .param("performanceId", performanceId)
                .param("startsAt", com.getit.common.time.Utc.toDb(startsAt))
                .query(Long.class)
                .optional();
    }

    private Long insertSession(Long performanceId, Instant startsAt, Instant now) {
            jdbcClient.sql("""
                            INSERT INTO performance_session (performance_id, starts_at, created_at)
                            VALUES (:performanceId, :startsAt, :now)
                            ON DUPLICATE KEY UPDATE id = id
                            """)
                    .param("performanceId", performanceId)
                    .param("startsAt", com.getit.common.time.Utc.toDb(startsAt))
                    .param("now", com.getit.common.time.Utc.toDb(now))
                    .update();
        // 업서트가 성공했으면 행은 반드시 있다. 없으면 공연이 없는 게 아니라 불변식이 깨진 것이다.
        return findSession(performanceId, startsAt).orElseThrow(() -> new IllegalStateException(
                "회차 업서트 직후 조회에 실패했다. performance=" + performanceId + ", startsAt=" + startsAt));
    }

    /** KOPIS 공연기간. 날짜 구간이며 시각이 아니다. */
    private record Period(LocalDate startsOn, LocalDate endsOn) {
    }
}
