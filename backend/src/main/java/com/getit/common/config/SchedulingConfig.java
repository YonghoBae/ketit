package com.getit.common.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * 배경 작업 활성화.
 *
 * <p>{@code getit.scheduling.enabled=false}로 통째로 끌 수 있게 해 둔 이유는 테스트다. 통합
 * 테스트가 도는 동안 대사·만료·복구 스캔이 같은 행을 건드리면, 실패했을 때 원인이 테스트인지
 * 스케줄러인지 구분되지 않는다. 스케줄러 자체를 검증하는 테스트는 빈을 직접 만들어 부른다.
 *
 * <p>운영에서는 켜져 있어야 한다({@code matchIfMissing = true}). 대사가 돌지 않으면
 * {@code UNKNOWN} 결제가 영원히 미확정으로 남고 매물도 {@code PAYMENT_PENDING}에 갇힌다.
 *
 * <p><b>단일 인스턴스 전제다.</b> 여러 인스턴스가 뜨면 같은 배치를 동시에 집는다. 그래도
 * 이중 결제는 나지 않는다 — 모든 경로가 조건부 갱신과 제공자 멱등키를 지나기 때문이다.
 * 다만 헛일이 늘어나므로, 인스턴스를 늘릴 때는 배치 선점(임대) 방식을 먼저 넣어야 한다.
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "getit.scheduling.enabled", havingValue = "true", matchIfMissing = true)
public class SchedulingConfig {
}
