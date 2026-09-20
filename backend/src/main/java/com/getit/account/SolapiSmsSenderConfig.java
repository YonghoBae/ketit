package com.getit.account;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import java.time.Duration;
import org.springframework.context.annotation.Primary;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * 키가 설정된 환경에서만 솔라피 발송기를 만든다.
 *
 * <p>{@code getit.sms.solapi.api-key}가 비어 있으면 이 빈은 <b>아예 만들어지지 않고</b>
 * {@link SmsSenderFallbackConfig}의 로깅 발송기가 남는다 — 로컬과 테스트가 그 상태다.
 * 판정을 {@code @ConditionalOnProperty}에 맡기는 이유는 빈 메서드에서 {@code null}을 돌려주면
 * 주입 지점이 깨지기 때문이다.
 *
 * <p>키가 있으면 {@code @Primary}가 붙은 이 빈이 대체 발송기를 이긴다. 대체 쪽의
 * {@code @ConditionalOnMissingBean}은 평범한 {@code @Configuration}에서 평가 순서가
 * 보장되지 않으므로 우선순위를 이쪽에서 명시한다.
 */
@Configuration
@EnableConfigurationProperties(SolapiProperties.class)
@ConditionalOnProperty(prefix = "getit.sms.solapi", name = "api-key")
public class SolapiSmsSenderConfig {

    private static final Logger log = LoggerFactory.getLogger(SolapiSmsSenderConfig.class);

    /**
     * 연결·응답 대기 상한.
     *
     * <p>발송은 인증 요청 트랜잭션이 커밋된 뒤 <b>같은 요청 스레드에서</b> 일어난다. 제공자가
     * 응답하지 않을 때 상한이 없으면 사용자의 요청이 그만큼 매달린다 — 이미 커밋된 일을
     * 기다리는 셈이라 의미도 없다.
     */
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(3);
    private static final Duration READ_TIMEOUT = Duration.ofSeconds(5);

    @Bean
    @Primary
    public SmsSender solapiSmsSender(SolapiProperties properties) {
        if (!properties.isConfigured()) {
            throw new IllegalStateException(
                    "getit.sms.solapi.api-key가 있으면 api-secret과 sender도 있어야 합니다. "
                            + "발신번호는 콘솔에 사전 등록된 번호여야 합니다.");
        }
        String sender = properties.sender();
        log.info("솔라피 SMS 발송기를 사용한다. sender=****{}",
                sender.substring(Math.max(0, sender.length() - 4)));
        return new SolapiSmsSender(properties, restClientBuilder());
    }

    /**
     * {@code RestClient.Builder}를 직접 만든다.
     *
     * <p>주입받지 않는 이유는 이 프로젝트가 쓰는 {@code spring-boot-starter-webmvc}에 그 빈을
     * 만드는 자동설정이 들어 있지 않기 때문이다 — 주입으로 뒀다가 키를 넣은 첫 기동에서
     * {@code NoSuchBeanDefinition}으로 컨텍스트가 죽었다. 제공자 호출 하나에 스타터를 더
     * 얹느니 여기서 만들고 상한만 명시한다.
     */
    private static RestClient.Builder restClientBuilder() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(CONNECT_TIMEOUT);
        factory.setReadTimeout(READ_TIMEOUT);
        return RestClient.builder().requestFactory(factory);
    }
}
