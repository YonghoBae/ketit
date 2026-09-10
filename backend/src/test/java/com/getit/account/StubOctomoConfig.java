package com.getit.account;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;

/**
 * 제공자 스텁 빈 하나. 인증이 필요한 테스트 클래스가 {@code @Import}로 가져간다.
 *
 * <p>클래스마다 중첩 설정을 두면 {@code @Import} 목록이 달라져 스프링 컨텍스트가 하나 더
 * 생긴다 — 같은 설정을 공유하면 캐시 키가 같아져 컨텍스트 하나로 끝난다. 자동 등록이 아니라
 * <b>가져가는 쪽이 명시</b>하므로, 인증을 쓰지 않는 테스트가 모르는 사이에 통과하지 않는다.
 */
@TestConfiguration
public class StubOctomoConfig {

    @Bean
    OctomoClient octomoClient() {
        return new StubOctomoClient();
    }
}
