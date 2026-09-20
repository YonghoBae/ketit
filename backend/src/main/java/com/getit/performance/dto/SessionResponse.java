package com.getit.performance.dto;

import com.getit.common.time.Kst;
import com.getit.performance.PerformanceSession;
import java.time.OffsetDateTime;

/** {@code GET /api/performances/{performanceId}/sessions} 목록 항목. */
public record SessionResponse(Long id, Long performanceId, OffsetDateTime startsAt) {

    public static SessionResponse from(PerformanceSession session) {
        return new SessionResponse(
                session.getId(),
                session.getPerformanceId(),
                Kst.at(session.getStartsAt()));
    }
}
