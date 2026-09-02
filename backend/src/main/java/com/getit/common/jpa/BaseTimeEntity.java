package com.getit.common.jpa;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;
import java.time.Instant;
import org.springframework.data.annotation.LastModifiedDate;

/**
 * {@code created_at}과 {@code updated_at}을 함께 갖는 엔터티의 부모.
 *
 * <p>ERD에서 두 컬럼을 모두 가진 테이블이 쓴다 — {@code user}, {@code listing}, {@code agent},
 * {@code payment}, {@code order}, {@code settlement}, {@code refund} 등이다.
 *
 * <p>{@code version}은 여기 두지 않는다. 낙관적 잠금이 필요한 리소스는
 * {@code listing}·{@code agent}·{@code payment_method}·{@code order}·{@code dispute} 다섯 개뿐이고
 * (trade-api.md §1.4), 나머지에 {@code @Version}이 딸려 들어가면 없는 동시성 계약을 만든다.
 * 필요한 엔터티가 각자 {@code @Version} 필드를 선언한다.
 */
@MappedSuperclass
public abstract class BaseTimeEntity extends BaseCreatedAtEntity {

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
