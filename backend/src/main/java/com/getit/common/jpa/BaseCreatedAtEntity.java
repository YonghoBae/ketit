package com.getit.common.jpa;

import jakarta.persistence.Column;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.MappedSuperclass;
import java.time.Instant;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

/**
 * {@code created_at}만 갖는 엔터티의 부모.
 *
 * <p>ERD의 여러 테이블이 "수정·삭제가 없으므로 {@code version}과 {@code updated_at}을 두지 않는다"고
 * 명시한다 — {@code notification}, {@code review}, {@code chat_message}, {@code point_transaction},
 * {@code phone_verification}, {@code user_session}, {@code performance_sync_run} 등이다.
 * 그런 엔터티는 이 클래스를 상속한다.
 *
 * <p>저장은 UTC다. API 표현의 {@code +09:00} 변환은 {@link com.getit.common.time.Kst}가 한다
 * (trade-api.md §1.2).
 *
 * <p><b>이 값을 손으로 채우지 않는다.</b> 28개 테이블 전부가 {@code created_at NOT NULL}이라
 * 각자 채우면 빠뜨린 곳이 런타임 제약 위반으로 터진다.
 */
@MappedSuperclass
@EntityListeners(AuditingEntityListener.class)
public abstract class BaseCreatedAtEntity {

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public Instant getCreatedAt() {
        return createdAt;
    }
}
