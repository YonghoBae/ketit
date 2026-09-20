package com.getit.common.time;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

/**
 * DATETIME(6) 컬럼과 {@link Instant} 사이의 변환. 컬럼은 UTC 벽시계로 저장된다(hibernate {@code jdbc.time_zone=UTC}).
 *
 * <p>JdbcClient에서 {@code java.sql.Timestamp}로 바인딩하거나 {@code getTimestamp}로 읽으면 MySQL 커넥터가 JVM 기본
 * 시간대(KST)로 벽시계를 만들어 9시간이 어긋난다. 실측: {@code 03:00Z}를 {@code Timestamp.from}으로 넣으면 {@code 12:00:00}이
 * 저장되고, UTC 벽시계 {@code 03:00:00}을 {@code getTimestamp}로 읽으면 전날 {@code 18:00Z}가 된다. 그래서 세션 타임존에
 * 기대지 않는 {@link LocalDateTime}으로만 오간다.
 */
public final class Utc {

    private Utc() {
    }

    /** 바인딩용. {@code null}은 {@code null}이다. */
    public static LocalDateTime toDb(Instant instant) {
        return instant == null ? null : LocalDateTime.ofInstant(instant, ZoneOffset.UTC);
    }

    /** 읽기용. NULL 컬럼은 {@code null}이다. */
    public static Instant fromDb(ResultSet rs, String column) throws SQLException {
        LocalDateTime value = rs.getObject(column, LocalDateTime.class);
        return value == null ? null : value.toInstant(ZoneOffset.UTC);
    }
}
