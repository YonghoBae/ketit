package com.getit.common.time;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;

class UtcTest {

    @Test
    void bindsAndReadsUtcWallClockRegardlessOfJvmZone() throws SQLException {
        Instant instant = Instant.parse("2026-09-07T03:00:00Z");
        assertThat(Utc.toDb(instant)).isEqualTo(LocalDateTime.of(2026, 9, 7, 3, 0));
        assertThat(Utc.toDb(null)).isNull();

        ResultSet rs = mock(ResultSet.class);
        when(rs.getObject("starts_at", LocalDateTime.class)).thenReturn(LocalDateTime.of(2026, 9, 7, 3, 0));
        when(rs.getObject("deleted_at", LocalDateTime.class)).thenReturn(null);
        assertThat(Utc.fromDb(rs, "starts_at")).isEqualTo(instant);
        assertThat(Utc.fromDb(rs, "deleted_at")).isNull();
    }
}
