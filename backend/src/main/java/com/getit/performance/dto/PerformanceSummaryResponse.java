package com.getit.performance.dto;

import com.getit.performance.Performance;
import java.time.LocalDate;

/** {@code GET /api/performances} 목록 항목. */
public record PerformanceSummaryResponse(
        Long id,
        String title,
        String genre,
        String venueName,
        String posterUrl,
        LocalDate startsOn,
        LocalDate endsOn) {

    public static PerformanceSummaryResponse from(Performance performance) {
        return new PerformanceSummaryResponse(
                performance.getId(),
                performance.getTitle(),
                performance.getGenre(),
                performance.getVenueName(),
                performance.getPosterUrl(),
                performance.getStartsOn(),
                performance.getEndsOn());
    }
}
