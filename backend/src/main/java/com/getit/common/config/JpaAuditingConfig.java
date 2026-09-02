package com.getit.common.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;

/**
 * {@code created_at}·{@code updated_at} 자동 기록을 켠다.
 *
 * <p>28개 테이블이 전부 이 두 컬럼을 {@code NOT NULL}로 갖는다
 * ({@code dispute_evidence}·{@code listing_dutch} 제외). 세 영역이 각자 손으로 채우면
 * 빠뜨린 곳이 런타임에 제약 위반으로 터지므로 공통에서 한 번만 켠다.
 *
 * <p>엔터티는 {@link com.getit.common.jpa.BaseCreatedAtEntity} 또는
 * {@link com.getit.common.jpa.BaseTimeEntity}를 상속하기만 하면 된다.
 */
@Configuration
@EnableJpaAuditing
public class JpaAuditingConfig {
}
