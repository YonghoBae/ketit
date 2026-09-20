package com.getit.common.idempotency;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * {@code idempotency_record} 저장소.
 *
 * <p>조회 축은 유니크 제약 {@code ux_idempotency_scope
 * (owner_user_id, method, route_template, resource_scope_key, `key`)}와 같다.
 */
public interface IdempotencyRecordRepository extends JpaRepository<IdempotencyRecord, String> {

    @Query("""
            select r from IdempotencyRecord r
            where r.ownerUserId = :ownerUserId
              and r.method = :method
              and r.routeTemplate = :routeTemplate
              and r.resourceScopeKey = :resourceScopeKey
              and r.key = :key
            """)
    Optional<IdempotencyRecord> findByScope(
            @Param("ownerUserId") Long ownerUserId,
            @Param("method") String method,
            @Param("routeTemplate") String routeTemplate,
            @Param("resourceScopeKey") String resourceScopeKey,
            @Param("key") String key);
}
