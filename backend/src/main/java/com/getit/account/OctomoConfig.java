package com.getit.account;

import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Conditional;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * 키가 있을 때만 OCTOMO 게이트웨이를 만든다.
 *
 * <p><b>대체 구현을 두지 않는다.</b> 솔라피는 키가 없으면 로그만 남기는 발송기가 남지만, 그건
 * 알림이라 못 보내도 웹 알림함이 원본을 갖고 있기 때문이다. 인증에서 조용히 통과시키는 스텁은
 * 아무나 남의 번호로 가입하게 만든다. 키가 없으면 빈이 없고, 인증 경로는 503을 낸다.
 *
 * <p>조건 판정은 {@code @ConditionalOnProperty}가 아니라 {@link OctomoProperties.Configured}다 —
 * 빈 문자열도 "설정됨"으로 세는 함정을 {@code WebPushProperties}에서 이미 겪었다.
 */
@Configuration
@EnableConfigurationProperties(OctomoProperties.class)
@Conditional(OctomoProperties.Configured.class)
public class OctomoConfig {

    private static final Logger log = LoggerFactory.getLogger(OctomoConfig.class);

    /**
     * 연결·응답 상한. 확인 호출은 사용자가 버튼을 누른 요청 스레드에서 일어나므로 상한이
     * 없으면 그 요청이 그대로 매달린다.
     */
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(3);
    private static final Duration READ_TIMEOUT = Duration.ofSeconds(5);

    @Bean
    public OctomoClient octomoClient(OctomoProperties properties) {
        log.info("OCTOMO 문자 인증을 사용한다. baseUrl={}, withinMinutes={}",
                properties.baseUrl(), properties.withinMinutes());
        return new OctomoRestClient(properties, restClientBuilder());
    }

    /**
     * {@code RestClient.Builder}를 직접 만든다 — 이 프로젝트의 스타터에는 그 빈을 만드는
     * 자동설정이 없다({@code SolapiSmsSenderConfig}가 같은 이유로 같은 일을 한다).
     */
    private static RestClient.Builder restClientBuilder() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(CONNECT_TIMEOUT);
        factory.setReadTimeout(READ_TIMEOUT);
        return RestClient.builder().requestFactory(factory);
    }
}
