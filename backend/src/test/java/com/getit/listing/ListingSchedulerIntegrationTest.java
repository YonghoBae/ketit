package com.getit.listing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;

import com.getit.TestcontainersConfiguration;
import com.getit.matching.ListingMatchingService;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;

/** AC-LIST-STATE-008과 AC-LIST-DUTCH-004~005를 실제 MySQL 조회로 검증한다. 매칭은 호출 여부만 본다. */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class ListingSchedulerIntegrationTest {

    private static final long SELLER = 55501L;
    private static final long PAST_SESSION = 55501L;
    private static final long FUTURE_SESSION = 55502L;

    @Autowired JdbcClient jdbc;
    @Autowired ListingScheduleRepository repository;
    @Autowired ExpiredListingHider hider;
    @MockitoBean ListingMatchingService matching;

    /** 틱 주기. 오프셋을 이 값과 창에서 계산해야 주기를 바꿔도 테스트가 거짓이 되지 않는다. */
    @Value("${getit.scheduling.listing-interval}") Duration tickInterval;

    ListingScheduler scheduler;
    Instant now;

    @BeforeEach
    void fixtures() {
        scheduler = new ListingScheduler(repository, hider, matching);
        now = Instant.parse("2026-09-07T03:00:00Z");
        jdbc.sql("INSERT INTO `user`(id,email,password_hash,nickname,created_at,updated_at) VALUES(:id,'scheduler@example.test','x','판매자',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))")
                .param("id", SELLER).update();
        jdbc.sql("INSERT INTO performance(id,kopis_id,title,venue_name,starts_on,ends_on,seat_grade_parsed,seat_grade_prices,created_at,updated_at) VALUES(55501,'SCHED55501','공연','공연장','2026-01-01','2099-12-31',FALSE,'{}',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))")
                .update();
        jdbc.sql("INSERT INTO performance_session(id,performance_id,starts_at,created_at) VALUES(:id,55501,:at,UTC_TIMESTAMP(6))")
                .param("id", PAST_SESSION).param("at", LocalDateTime.ofInstant(now.minus(Duration.ofMinutes(1)), ZoneOffset.UTC)).update();
        jdbc.sql("INSERT INTO performance_session(id,performance_id,starts_at,created_at) VALUES(:id,55501,:at,UTC_TIMESTAMP(6))")
                .param("id", FUTURE_SESSION).param("at", LocalDateTime.ofInstant(now.plus(Duration.ofDays(30)), ZoneOffset.UTC)).update();
    }

    private void listing(long id, long sessionId, String type, String status) {
        jdbc.sql("INSERT INTO listing(id,seller_id,session_id,type,status,quantity,seat_type,seat_grade,floor,row_no,seat_numbers,delivery,price,face_value,created_at,updated_at) VALUES(:id,:seller,:session,:type,:status,1,'RESERVED','VIP',1,'A','[1]','[\"PIN\"]',100000,100000,'2026-09-01 00:00:00',UTC_TIMESTAMP(6))")
                .param("id", id).param("seller", SELLER).param("session", sessionId).param("type", type).param("status", status).update();
    }

    /** 10분 간격 10,000원 하락, 시작가 100,000원, 최저가 60,000원인 더치를 {@code startedAgo} 전에 시작한 것으로 둔다. */
    private void dutch(long id, String status, Duration startedAgo) {
        listing(id, FUTURE_SESSION, "DUTCH", status);
        jdbc.sql("INSERT INTO listing_dutch(listing_id,start_price,floor_price,step_amount,step_interval_sec,started_at) VALUES(:id,100000,60000,10000,600,:at)")
                .param("id", id).param("at", LocalDateTime.ofInstant(now.minus(startedAgo), ZoneOffset.UTC)).update();
    }

    private Integer version(long id) {
        return jdbc.sql("SELECT version FROM listing WHERE id = :id").param("id", id).query(Integer.class).single();
    }

    private boolean hidden(long id) {
        return jdbc.sql("SELECT deleted_at IS NOT NULL FROM listing WHERE id = :id").param("id", id).query(Boolean.class).single();
    }

    /** AC-LIST-STATE-008. */
    @Test
    void hidesOnlyAvailableListingsOfStartedSessionsWithoutChangingStatus() {
        listing(55511, PAST_SESSION, "NORMAL", "AVAILABLE");
        listing(55512, PAST_SESSION, "NORMAL", "RESERVED");
        listing(55513, PAST_SESSION, "NORMAL", "PAYMENT_PENDING");
        listing(55514, FUTURE_SESSION, "NORMAL", "AVAILABLE");

        scheduler.tick(now);

        assertThat(hidden(55511)).isTrue();
        assertThat(jdbc.sql("SELECT status FROM listing WHERE id = 55511").query(String.class).single()).isEqualTo("AVAILABLE");
        assertThat(version(55511)).isEqualTo(1);
        assertThat(List.of(hidden(55512), hidden(55513), hidden(55514))).containsOnly(false);
        assertThat(List.of(version(55512), version(55513), version(55514))).containsOnly(0);

        // 예약이 만료돼 AVAILABLE로 돌아온 매물은 다음 틱이 집는다. 이미 내린 매물은 두 번 처리하지 않는다.
        jdbc.sql("UPDATE listing SET status = 'AVAILABLE' WHERE id = 55512").update();
        scheduler.tick(now.plusSeconds(60));

        assertThat(hidden(55512)).isTrue();
        assertThat(version(55511)).isEqualTo(1);
        assertThat(hidden(55514)).isFalse();
        verify(matching, never()).matchForListing(org.mockito.ArgumentMatchers.anyLong());
    }

    /** AC-LIST-DUTCH-004: 창 안에서 단가가 내려간 AVAILABLE 더치만, 각각 1회. */
    @Test
    void matchesOnlyDutchListingsThatDroppedInsideTheWindow() {
        // 창 한가운데. 숫자를 박으면 주기를 바꿀 때 이 테스트가 조용히 거짓이 된다.
        long inside = repository.windowSeconds() / 2;
        dutch(55521, "AVAILABLE", Duration.ofMinutes(10).plusSeconds(inside)); // 창 안에서 경계 통과 — 대상
        dutch(55522, "AVAILABLE", Duration.ofMinutes(30).plusSeconds(inside)); // 창 안이지만 아래에서 숨김 — 제외
        dutch(55523, "AVAILABLE", Duration.ofMinutes(15));                     // 경계 5분 전 통과 — 창 밖
        dutch(55524, "SOLD", Duration.ofMinutes(10).plusSeconds(inside));      // 팔린 매물 — 제외
        dutch(55525, "AVAILABLE", Duration.ofMinutes(50).plusSeconds(inside)); // 최저가 도달 후 구간만 증가 — 단가 불변
        dutch(55526, "AVAILABLE", Duration.ofMinutes(40).plusSeconds(inside)); // 이 구간에서 최저가에 도달 — 대상
        jdbc.sql("UPDATE listing SET deleted_at = UTC_TIMESTAMP(6) WHERE id = 55522").update();
        dutch(55527, "AVAILABLE", Duration.ofMinutes(10).plusSeconds(inside));

        scheduler.tick(now);

        verify(matching).matchForListing(55521L);
        verify(matching).matchForListing(55526L);
        verify(matching).matchForListing(55527L);
        verifyNoMoreInteractions(matching);
    }

    /**
     * AC-LIST-DUTCH-005: 같은 경계가 연속한 두 틱의 창에 걸리면 두 번 호출되며 저장 흔적은 없다.
     *
     * <p><b>창 &gt; 주기 불변식을 이 테스트가 고정한다.</b> 창이 주기보다 짧아지면 겹침이 사라져
     * 두 번째 틱이 같은 경계를 보지 못하고, 그때는 두 틱 사이에 떨어진 하락을 영영 잃는다.
     */
    @Test
    void overlappingWindowsCallMatchingTwiceWithoutStoringAnything() {
        long overlap = repository.windowSeconds() - tickInterval.toSeconds();
        assertThat(overlap).as("조회 창은 틱 주기보다 길어야 한다").isPositive();
        // 겹침 구간 안에서 경계를 통과시킨다 — 두 틱 모두의 창에 걸리는 유일한 자리다.
        dutch(55531, "AVAILABLE", Duration.ofMinutes(10).plusSeconds(overlap - 1));
        int columns = jdbc.sql("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'listing_dutch'")
                .query(Integer.class).single();

        scheduler.tick(now);
        scheduler.tick(now.plus(tickInterval));

        verify(matching, times(2)).matchForListing(55531L);
        assertThat(columns).isEqualTo(6);
        assertThat(jdbc.sql("SELECT start_price FROM listing_dutch WHERE listing_id = 55531").query(Integer.class).single()).isEqualTo(100000);
    }
}
