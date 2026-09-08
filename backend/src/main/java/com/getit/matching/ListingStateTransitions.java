package com.getit.matching;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.time.Utc;
import com.getit.contract.ListingStateService;
import java.time.Instant;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 매물 상태 쓰기를 거래 영역에 유지한다. 호출자의 매물 잠금 트랜잭션에 합류한다. */
@Service
public class ListingStateTransitions implements ListingStateService {
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(ListingStateTransitions.class);
    private final JdbcClient jdbc;
    public ListingStateTransitions(JdbcClient jdbc) { this.jdbc = jdbc; }

    @Override @Transactional
    public void reserveForOffer(Long id, Long buyerId, Instant until, int version) {
        State state = lock(id);
        if (state.version() != version) throw ApiException.of(ErrorCode.VERSION_CONFLICT);
        if (!"AVAILABLE".equals(state.status()) || state.hidden() || !state.startsAt().isAfter(Instant.now())) throw conflict("LISTING_NOT_AVAILABLE");
        jdbc.sql("UPDATE listing SET status='RESERVED',reserved_buyer_id=:buyer,reserved_until=:until,version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=:id")
                .param("buyer", buyerId).param("until", Utc.toDb(until)).param("id", id).update();
    }

    @Override @Transactional
    public void releaseReservation(Long id) {
        State state = lock(id);
        if (!"RESERVED".equals(state.status())) {
            // 멱등이다. 만료 스케줄러와 제안가 결제가 같은 매물을 두고 경합하면 진 쪽이 여기로 온다(OFFER-RESV-005).
            log.debug("예약이 아닌 매물의 예약 해제 요청을 건너뛴다. listing={}, status={}", id, state.status());
            return;
        }
        jdbc.sql("UPDATE listing SET status=:status,reserved_buyer_id=NULL,reserved_until=NULL,version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=:id")
                .param("status", "ACTIVE".equals(state.sellerStatus()) ? "AVAILABLE" : "SUSPENDED_BY_POLICY").param("id", id).update();
    }

    @Override @Transactional
    public void reactivate(Long id, int version) {
        State state = lock(id);
        if (state.deleted()) throw conflict("LISTING_PERMANENTLY_DELETED");
        if (!"SUSPENDED_BY_POLICY".equals(state.status()) && !state.hidden()) throw conflict("LISTING_NOT_SUSPENDED");
        if (state.version() != version) throw ApiException.of(ErrorCode.VERSION_CONFLICT);
        if (!state.startsAt().isAfter(Instant.now())) throw conflict("SESSION_ALREADY_STARTED");
        if (!"ACTIVE".equals(state.sellerStatus())) throw conflict("SELLER_SUSPENDED");
        jdbc.sql("UPDATE listing SET status='AVAILABLE',deleted_at=NULL,version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=:id")
                .param("id", id).update();
    }

    private State lock(Long id) {
        return jdbc.sql("SELECT l.status,l.version,l.deleted_at,l.permanently_deleted_at,u.seller_status,s.starts_at FROM listing l JOIN `user` u ON u.id=l.seller_id JOIN performance_session s ON s.id=l.session_id WHERE l.id=:id FOR UPDATE")
                .param("id", id).query((rs,n) -> new State(rs.getString("status"),rs.getInt("version"),Utc.fromDb(rs,"deleted_at")!=null,
                        Utc.fromDb(rs,"permanently_deleted_at")!=null,rs.getString("seller_status"),Utc.fromDb(rs,"starts_at")))
                .optional().orElseThrow(() -> ApiException.of(HttpStatus.NOT_FOUND, "LISTING_NOT_FOUND", "매물을 찾을 수 없습니다."));
    }
    private static ApiException conflict(String code) { return ApiException.of(HttpStatus.CONFLICT, code, "현재 상태에서 매물을 변경할 수 없습니다."); }
    private record State(String status,int version,boolean hidden,boolean deleted,String sellerStatus,Instant startsAt) { }
}
