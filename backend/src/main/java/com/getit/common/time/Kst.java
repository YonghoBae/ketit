package com.getit.common.time;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/**
 * 시각 표현 규칙. 정본은 docs/api/trade-api.md §1.2다.
 *
 * <ul>
 *   <li>저장은 MySQL {@code DATETIME(6)} UTC다.</li>
 *   <li>API 표현은 ISO-8601 {@code +09:00}이다(예: {@code 2026-08-26T18:00:00+09:00}).</li>
 *   <li>변환은 애플리케이션이 {@code Asia/Seoul} 기준으로 수행한다. DB에 타임존 변환을 맡기지 않는다.</li>
 * </ul>
 */
public final class Kst {

    public static final ZoneId ZONE = ZoneId.of("Asia/Seoul");

    private static final DateTimeFormatter FORMATTER = DateTimeFormatter.ISO_OFFSET_DATE_TIME;

    private Kst() {
    }

    /** UTC 시점을 API 표현용 KST 오프셋 시각으로 바꾼다. */
    public static OffsetDateTime at(Instant instant) {
        return instant == null ? null : instant.atZone(ZONE).toOffsetDateTime();
    }

    /** UTC 시점을 ISO-8601 {@code +09:00} 문자열로 만든다. */
    public static String format(Instant instant) {
        return instant == null ? null : FORMATTER.format(at(instant));
    }

    public static Instant now() {
        return Instant.now();
    }
}
