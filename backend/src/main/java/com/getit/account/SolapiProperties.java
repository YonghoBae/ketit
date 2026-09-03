package com.getit.account;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 솔라피 SMS 제공자 설정. 계약의 정본은 docs/integrations/solapi-sms-contract.md다.
 *
 * <p>{@code apiKey}가 비어 있으면 {@link SolapiSmsSender} 빈이 아예 만들어지지 않고
 * 로컬용 대체 발송기가 남는다. 키를 코드나 설정 파일에 넣지 않고 환경 변수로만 주입한다.
 *
 * @param apiKey    콘솔에서 발급한 API Key
 * @param apiSecret 서명 키. 로그·응답 어디에도 나가지 않는다
 * @param sender    발신번호. <b>콘솔에 사전 등록된 번호여야 한다</b> — 등록되지 않은 번호로는
 *                  제공자가 거절한다(전기통신사업법상 발신번호 사전등록)
 * @param baseUrl   API 호스트. 테스트에서 갈아끼운다
 */
@ConfigurationProperties(prefix = "getit.sms.solapi")
public record SolapiProperties(String apiKey, String apiSecret, String sender, String baseUrl) {

    public SolapiProperties {
        if (baseUrl == null || baseUrl.isBlank()) {
            baseUrl = "https://api.solapi.com";
        }
    }

    public boolean isConfigured() {
        return apiKey != null && !apiKey.isBlank()
                && apiSecret != null && !apiSecret.isBlank()
                && sender != null && !sender.isBlank();
    }
}
