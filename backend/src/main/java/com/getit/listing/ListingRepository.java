package com.getit.listing;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import jakarta.persistence.LockModeType;
import java.util.Optional;

/**
 * {@code listing} 저장소. 쓰기 소유자는 BE-3이다.
 *
 * <p>조회 조건에 {@code deleted_at IS NULL}을 넣는 파생 메서드를 두지 않는다 — 숨김 매물도
 * 읽어야 하는 경로가 있고({@code GET /api/listings/mine}), 노출 여부 판단은 서비스가 한다.
 */
public interface ListingRepository extends JpaRepository<Listing, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select l from Listing l where l.id = :id")
    Optional<Listing> findForUpdate(Long id);
}
