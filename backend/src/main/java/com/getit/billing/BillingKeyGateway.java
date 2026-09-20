package com.getit.billing;

import com.getit.contract.ProviderOutcome;

/**
 * 빌링키 발급·삭제. 제공자 계약의 정본은 docs/integrations/toss-payments-contract.md다.
 *
 * <p>승인·취소({@link com.getit.contract.CardPaymentGateway})와 나누어 둔 이유는 호출자가
 * 다르기 때문이다 — 빌링키의 수명은 BE-1(결제수단)이, 그 키를 쓴 승인은 BE-2(매칭·구매)가
 * 소유한다.
 *
 * <h2>호출자가 지켜야 할 것</h2>
 * <ul>
 *   <li><b>DB 트랜잭션 밖에서 부른다</b>(backend-spring-convention.md §6).</li>
 *   <li><b>{@code providerIdempotencyKey}를 먼저 커밋하고 부른다.</b> 재시도는 같은 값을
 *       재사용한다 — 토스가 원 응답을 재생하므로 두 번째 빌링키가 발급되지 않는다(§1.7 (1)).</li>
 *   <li>{@link ProviderOutcome#UNKNOWN}에 원 호출을 재전송하지 않는다.</li>
 * </ul>
 *
 * <p>이 경계는 {@code financial_operation} 마커를 쓰지 않는다 — 그건 SSAFY 금융망 쪽이다.
 */
public interface BillingKeyGateway {

    /**
     * 카드로 빌링키를 발급한다({@code POST /v1/billing/authorizations/card}). 단일 호출이다.
     *
     * @param providerIdempotencyKey 커밋해 둔 멱등키. 재시도마다 같은 값
     * @param customerKey            GETIT이 정하는 사용자 식별자. 카드 정보와 무관하다
     * @param card                   카드 원문. <b>저장하지 않으며 이 호출 밖으로 나가지 않는다</b>
     */
    IssuedBillingKey issue(String providerIdempotencyKey, String customerKey, CardCredentials card);

    /**
     * 빌링키를 삭제한다.
     *
     * <p>실패해도 사용자 관점의 해지는 이미 성립해 있다 — GETIT 쪽 {@code REVOKED}를 먼저
     * 커밋하기 때문이다(trade-api.md §2 DELETE). 그래서 결과를 예외로 올리지 않는다.
     */
    ProviderOutcome delete(String providerIdempotencyKey, String billingKey);

    /**
     * 카드 원문. <b>로그·응답·DB 어디에도 남기지 않는다</b>(trade-api.md §1.8).
     *
     * <p>{@code toString}을 재정의해 실수로 로그에 실려도 값이 새지 않게 한다.
     */
    record CardCredentials(
            String number,
            String expirationYear,
            String expirationMonth,
            String password,
            String identityNumber) {

        @Override
        public String toString() {
            return "CardCredentials[비노출]";
        }
    }

    /**
     * 발급 결과.
     *
     * <p>카드에 관한 사실은 전부 여기서 온다 — 발급사도 카드 종류도 사용자가 신고한 값이
     * 아니라 카드번호를 검증한 제공자가 알려준 값이다.
     *
     * @param billingKey   성공 시 토스가 준 {@code billingKey}. 아니면 {@code null}
     * @param maskedNumber 성공 시 마스킹 카드번호. 아니면 {@code null}
     * @param issuerCode   성공 시 {@code card.issuerCode}(두 자리 코드). 아니면 {@code null}
     * @param cardType     성공 시 {@code card.cardType}(`신용`·`체크`·`기프트`). 아니면 {@code null}
     */
    record IssuedBillingKey(
            ProviderOutcome outcome, String billingKey, String maskedNumber,
            String issuerCode, String cardType) {

        public static IssuedBillingKey of(ProviderOutcome outcome) {
            return new IssuedBillingKey(outcome, null, null, null, null);
        }
    }
}
