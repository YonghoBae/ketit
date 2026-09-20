package com.getit.performance.dto;

import com.getit.performance.Performance;
import java.time.LocalDate;
import java.util.Map;

/**
 * {@code GET /api/performances/{performanceId}} 응답.
 * 형태의 정본은 docs/api/performance-catalog-api.md §2다.
 *
 * <p>엔터티를 그대로 노출하지 않는다(backend-spring-convention.md §2). {@code kopis_id}는
 * 비노출이고 {@code lastSyncedAt}·{@code createdAt}도 응답 필드가 아니다 — 명세에 없는 값을
 * 얹으면 클라이언트가 그것에 기대기 시작한다.
 *
 * <p>{@code dtguidance}에서 유래한 필드는 없다. 저장하지 않으므로 노출할 값 자체가 없다
 * ({@code PERF-SESSION-001}).
 *
 * @param seatScale        공연장 총 객석수 참고값. 좌석 관련 판단의 근거로 쓰지 않는다
 *                         ({@code PERF-VERIFY-002}). KOPIS가 주지 않았으면 null
 * @param seatGradePrices  {@code seatGradeParsed}가 false면 항상 빈 객체다({@code PERF-PRICE-003})
 * @param sessionCount     생성된 회차 수. 아무도 판 적 없는 공연이면 0
 */
public record PerformanceDetailResponse(
        Long id,
        String title,
        String genre,
        String venueName,
        String posterUrl,
        LocalDate startsOn,
        LocalDate endsOn,
        Integer seatScale,
        boolean seatGradeParsed,
        Map<String, Integer> seatGradePrices,
        long sessionCount) {

    public static PerformanceDetailResponse of(Performance performance, long sessionCount) {
        return new PerformanceDetailResponse(
                performance.getId(),
                performance.getTitle(),
                performance.getGenre(),
                performance.getVenueName(),
                performance.getPosterUrl(),
                performance.getStartsOn(),
                performance.getEndsOn(),
                performance.getSeatScale(),
                performance.isSeatGradeParsed(),
                // 파싱 실패는 빈 객체로 나간다. null을 보내면 클라이언트가 분기를 하나 더 갖는다.
                performance.isSeatGradeParsed() ? performance.getSeatGradePrices() : Map.of(),
                sessionCount);
    }
}
