package com.getit.performance.dto;

import com.getit.performance.Performance;
import java.util.Comparator;
import java.util.List;

/** {@code GET /api/performances/{performanceId}/seat-grades} 응답. */
public record SeatGradeResponse(
        Long performanceId,
        boolean seatGradeParsed,
        boolean faceValueInputRequired,
        List<Grade> grades) {

    public record Grade(String name, int faceValue) {
    }

    public static SeatGradeResponse from(Performance performance) {
        List<Grade> grades = performance.getSeatGradePrices().entrySet().stream()
                .map(entry -> new Grade(entry.getKey(), entry.getValue()))
                .sorted(Comparator.comparingInt(Grade::faceValue).reversed()
                        .thenComparing(Grade::name))
                .toList();
        return new SeatGradeResponse(
                performance.getId(),
                performance.isSeatGradeParsed(),
                !performance.isSeatGradeParsed(),
                grades);
    }
}
