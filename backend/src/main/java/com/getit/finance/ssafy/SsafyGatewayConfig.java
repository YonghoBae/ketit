package com.getit.finance.ssafy;

import com.getit.contract.AccountAuthGateway;
import com.getit.contract.BankTransferGateway;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * SSAFY 금융망 게이트웨이 배선.
 *
 * <p>{@code com.getit.billing.CardGatewayConfig}와 같은 패턴이다 — {@code api-key}가 있으면
 * 진짜 클라이언트를 {@code @Primary}로 올리고, 없으면 {@code com.getit.contract.stub}의
 * 스텁이 남아 시끄럽게 실패한다.
 *
 * <p><b>{@code getit.ssafy.api-key}에 기본값을 두지 않는다.</b> 빈 문자열이라도 값이 있으면
 * {@code @ConditionalOnProperty}가 "설정됨"으로 보고 인증이 깨진 클라이언트를 올린다. 그러면
 * 모든 호출이 거절을 받고, 그 거절은 {@code FAILED}(제공자의 명확한 거절)로 읽혀 정산이
 * 실패로 확정된다. 키가 없으면 스텁이 남는 편이 낫다.
 */
@Configuration
@EnableConfigurationProperties(SsafyProperties.class)
public class SsafyGatewayConfig {

    private static final Logger log = LoggerFactory.getLogger(SsafyGatewayConfig.class);

    /** 1원 송금·이체는 사용자가 기다리는 호출이 아니지만, 무한정 매달리게 두지 않는다. */
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(5);
    private static final Duration READ_TIMEOUT = Duration.ofSeconds(15);

    @Bean
    @Primary
    @ConditionalOnProperty(prefix = "getit.ssafy", name = "api-key")
    public AccountAuthGateway ssafyAccountAuthGateway(SsafyProperties properties) {
        log.info("SSAFY 금융망 계좌 인증 게이트웨이를 사용한다. baseUrl={}", properties.baseUrl());
        return new SsafyAccountAuthGateway(client(properties), properties.demandDepositProduct());
    }

    /**
     * 정산 이체는 플랫폼 계정 설정이 함께 있어야 올린다. 키만 있고 계좌·플랫폼 키가 없으면
     * 이체 요청이 제공자에게 거절당하고, 그 거절은 {@code FAILED}로 읽혀 정산이 실패로
     * 확정된다 — 스텁이 남아 미구현으로 드러나는 편이 낫다.
     */
    @Bean
    @Primary
    @ConditionalOnProperty(
            prefix = "getit.ssafy",
            name = {"api-key", "platform-user-key", "platform-account-no"})
    public BankTransferGateway ssafyBankTransferGateway(SsafyProperties properties) {
        log.info("SSAFY 금융망 정산 이체 게이트웨이를 사용한다. baseUrl={}", properties.baseUrl());
        return new SsafyBankTransferGateway(
                client(properties), properties.platformUserKey(), properties.platformAccountNo());
    }

    private static SsafyFinanceClient client(SsafyProperties properties) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(CONNECT_TIMEOUT);
        factory.setReadTimeout(READ_TIMEOUT);
        RestClient restClient = RestClient.builder()
                .baseUrl(properties.baseUrl())
                .requestFactory(factory)
                .build();
        return new SsafyFinanceClient(restClient, properties.apiKey());
    }
}
