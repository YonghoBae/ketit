package com.getit.finance.ssafy;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * SSAFY 교육용 금융망 설정. 계약은 docs/integrations/ssafy-card-payment-contract.md다.
 *
 * <p>환경 변수 이름은 prefix에서 나온다 — {@code getit.ssafy.api-key}는
 * {@code GETIT_SSAFY_API_KEY}다. 한 토막만 틀리면 오류가 나지 않고 스텁이 남으므로
 * 이름의 정본은 {@code backend/.env.example}이고 {@link SsafyEnvVarNameTest}가 고정한다.
 *
 * @param apiKey           앱 관리자 키(32자). 없으면 게이트웨이를 올리지 않고 스텁이 남는다
 * @param baseUrl          제공자 base URL
 * @param platformUserKey  <b>플랫폼</b> 계정의 사용자 키. 정산 이체·대사 조회가 쓴다.
 *                         1원 인증 쪽은 판매자 키를 쓰므로 이 값을 쓰지 않는다(계약 문서 §userKey)
 * @param platformAccountNo 정산 출금 계좌(플랫폼). 이체 요청의 {@code withdrawalAccountNo}다
 */
@ConfigurationProperties("getit.ssafy")
public record SsafyProperties(
        String apiKey, String baseUrl, String platformUserKey, String platformAccountNo) {

    public static final String DEFAULT_BASE_URL = "https://finopenapi.ssafy.io/ssafy/api/v1";

    public SsafyProperties {
        if (baseUrl == null || baseUrl.isBlank()) {
            baseUrl = DEFAULT_BASE_URL;
        }
    }
}
