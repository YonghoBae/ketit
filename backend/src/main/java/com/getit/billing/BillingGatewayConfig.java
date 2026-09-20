package com.getit.billing;

import com.getit.contract.ProviderOutcome;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * 빌링키 게이트웨이 선택. 시크릿키가 있으면 토스, 없으면 사용 불가 게이트웨이다.
 *
 * <p>키가 없을 때 "성공한 척하는" 게이트웨이를 두지 않는다. 그러면 로컬에서 등록이 되는 것처럼
 * 보이지만 그 빌링키로는 아무것도 승인되지 않아, 문제를 훨씬 뒤에서 만나게 된다. 대신 명확히
 * 503을 돌려준다 — 토스 테스트 시크릿키는 회원가입만으로 즉시 발급된다.
 */
@Configuration
@EnableConfigurationProperties(TossPaymentsProperties.class)
public class BillingGatewayConfig {

    private static final Logger log = LoggerFactory.getLogger(BillingGatewayConfig.class);

    /** 제공자 호출 상한. 결제수단 등록은 사용자가 화면에서 기다리는 요청이다. */
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(3);
    private static final Duration READ_TIMEOUT = Duration.ofSeconds(10);

    @Bean
    @Primary
    @ConditionalOnProperty(prefix = "getit.toss", name = "secret-key")
    public BillingKeyGateway tossBillingKeyGateway(TossPaymentsProperties properties) {
        log.info("토스페이먼츠 빌링키 게이트웨이를 사용한다. baseUrl={}", properties.baseUrl());
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(CONNECT_TIMEOUT);
        factory.setReadTimeout(READ_TIMEOUT);
        return new TossBillingKeyGateway(properties, RestClient.builder().requestFactory(factory));
    }

    /**
     * 키가 없는 환경(로컬·테스트)용. 모든 호출이 {@link ProviderOutcome#UNKNOWN}이며
     * 서비스는 이것을 503으로 옮긴다.
     */
    @Bean
    @ConditionalOnMissingBean(BillingKeyGateway.class)
    public BillingKeyGateway unavailableBillingKeyGateway() {
        log.info("토스 시크릿키가 없어 결제수단 등록이 503으로 응답한다. "
                + "getit.toss.secret-key를 주입하면 활성화된다.");
        return new BillingKeyGateway() {

            @Override
            public IssuedBillingKey issue(String key, String customerKey, CardCredentials card) {
                return IssuedBillingKey.of(ProviderOutcome.UNKNOWN);
            }

            @Override
            public ProviderOutcome delete(String key, String billingKey) {
                return ProviderOutcome.UNKNOWN;
            }
        };
    }
}
