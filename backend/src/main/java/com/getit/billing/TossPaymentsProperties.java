package com.getit.billing;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 토스페이먼츠 설정. 계약의 정본은 docs/integrations/toss-payments-contract.md다.
 *
 * <p>인증은 {@code Authorization: Basic base64(시크릿키:)} 하나다. 테스트 시크릿키는 회원가입만으로
 * 즉시 발급되며 전자결제 계약이 필요 없다.
 *
 * @param secretKey 시크릿키. 로그·응답 어디에도 나가지 않는다
 * @param baseUrl   API 호스트. 테스트에서 갈아끼운다
 */
@ConfigurationProperties(prefix = "getit.toss")
public record TossPaymentsProperties(String secretKey, String baseUrl) {

    public TossPaymentsProperties {
        if (baseUrl == null || baseUrl.isBlank()) {
            baseUrl = "https://api.tosspayments.com";
        }
    }
}
