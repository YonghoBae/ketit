package com.getit.listing;

import com.getit.contract.ListingUnavailableEvent;
import com.getit.common.time.Utc;
import java.time.Instant;
import java.time.LocalDateTime;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 회차가 지난 매물 한 건을 비활성한다. 정본은 {@code LIST-STATE-008}과 listing-api.md §4.2다.
 *
 * <p>처리는 {@code POST /api/listings/{listingId}/hide}와 완전히 같다({@code LIST-STATE-003}) —
 * 행을 남기고 {@code deleted_at}에 현재 시각을 쓰며 {@code version}을 1 올린다.
 * {@code listing.status}는 그대로 두고 새 상태 값을 만들지 않는다. 판매자 요청 경로와 달리
 * 소유자·버전 검증이 없으므로 {@link ListingLifecycleService}를 거치지 않고 같은 UPDATE를 직접 쓴다.
 *
 * <p>호출자(스케줄러)는 트랜잭션 밖이므로 호출마다 트랜잭션 하나다. 매물 행을 먼저 잠그고 조건을
 * 다시 읽어, 같은 순간 예약·선점이 들어온 매물은 건드리지 않는다.
 */
@Service
public class ExpiredListingHider {

    private final JdbcClient jdbc;
    private final ApplicationEventPublisher events;

    public ExpiredListingHider(JdbcClient jdbc, ApplicationEventPublisher events) {
        this.jdbc = jdbc;
        this.events = events;
    }

    /** @return 실제로 비활성했으면 true. 이미 처리됐거나 조건이 바뀌었으면 false */
    @Transactional
    public boolean hide(Long listingId, Instant now) {
        LocalDateTime at = Utc.toDb(now);
        boolean eligible = jdbc.sql("""
                        SELECT l.id
                        FROM listing l
                        JOIN performance_session s ON s.id = l.session_id
                        WHERE l.id = :id AND l.status = 'AVAILABLE' AND l.deleted_at IS NULL AND s.starts_at <= :now
                        FOR UPDATE
                        """)
                .param("id", listingId)
                .param("now", at)
                .query(Long.class)
                .optional()
                .isPresent();
        if (!eligible) {
            return false;
        }
        jdbc.sql("UPDATE listing SET deleted_at = :now, version = version + 1, updated_at = :now WHERE id = :id")
                .param("id", listingId)
                .param("now", at)
                .update();
        events.publishEvent(new ListingUnavailableEvent(listingId));
        return true;
    }
}
