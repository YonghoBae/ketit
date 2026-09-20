package com.getit.billing;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 토스페이먼츠 설정. 계약의 정본은 docs/integrations/toss-payments-contract.md다.
 *
 * <p>인증은 {@code Authorization: Basic base64(시크릿키:)} 하나다. 테스트 시크릿키는 회원가입만으로
 * 즉시 발급되며 전자결제 계약이 필요 없다.
 *
 * <h2>키가 둘인 이유</h2>
 * 토스는 <b>연동 방식별로 상점이 갈린다.</b> 한 키로 두 경로를 다 쓸 수 없다 —
 * API 개별 연동 키({@code test_sk_})로 결제위젯을 띄우면 "주문서형, 결제창형 연동 키의
 * 클라이언트 키로 SDK를 연동해주세요"로 거절되고, 반대로 주문서형 키({@code test_gsk_})로
 * 빌링 API를 부르면 {@code 404 NOT_FOUND_MERCHANT}가 온다.
 *
 * <p>어느 상점으로 부를지는 {@code payment.agent_id}가 정한다
 * ({@link com.getit.contract.CardPaymentGateway.Merchant#of}).
 *
 * @param secretKey       빌링 상점 시크릿키({@code test_sk_}). 자동구매 승인과 등록 카드 결제
 * @param widgetSecretKey 위젯 상점 시크릿키({@code test_gsk_}). 수동구매·가격제안 결제창.
 *                        학생 프로젝트는 전자결제 신청 대상이 아니라 토스 문서에 공개된
 *                        <b>문서 상점 테스트 키</b>를 쓴다 — 그 상점의 테스트 결제 내역은
 *                        누구나 조회·취소할 수 있으므로 라이브 전환 시 반드시 교체한다
 * @param baseUrl         API 호스트. 테스트에서 갈아끼운다
 */
@ConfigurationProperties(prefix = "getit.toss")
public record TossPaymentsProperties(String secretKey, String widgetSecretKey, String baseUrl) {

    public TossPaymentsProperties {
        if (baseUrl == null || baseUrl.isBlank()) {
            baseUrl = "https://api.tosspayments.com";
        }
    }
}
