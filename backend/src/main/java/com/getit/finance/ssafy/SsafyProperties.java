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
 * @param demandDepositProduct 가입 시 데모 계좌를 열 수시입출금 상품의 {@code accountTypeUniqueNo}.
 *                         비어 있으면 자동 개설을 하지 않고 기존 수동 연결 경로만 남는다
 */
@ConfigurationProperties("getit.ssafy")
public record SsafyProperties(
        String apiKey, String baseUrl, String platformUserKey, String platformAccountNo,
        String demandDepositProduct) {

    public static final String DEFAULT_BASE_URL = "https://finopenapi.ssafy.io/ssafy/api/v1";

    /**
     * 우리 apiKey로 이미 등록돼 있는 {@code 한국은행 수시입출금 상품}.
     *
     * <p><b>비밀값이 아니라 우리 계정의 데이터라서 기본값을 둔다.</b> {@code api-key}와 달리
     * 이 값이 틀려도 인증이 깨지지 않는다 — 계좌 개설이 거절되고 자동 개설만 건너뛴다.
     * apiKey를 바꾸면 이 상품도 그 계정에 다시 등록해야 한다.
     */
    public static final String DEFAULT_DEMAND_DEPOSIT_PRODUCT = "001-1-0004f9a6279245";

    public SsafyProperties {
        if (baseUrl == null || baseUrl.isBlank()) {
            baseUrl = DEFAULT_BASE_URL;
        }
        if (demandDepositProduct == null || demandDepositProduct.isBlank()) {
            demandDepositProduct = DEFAULT_DEMAND_DEPOSIT_PRODUCT;
        }
    }
}
