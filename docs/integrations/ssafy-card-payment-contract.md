# SSAFY 카드 자동결제 연동 계약

> 근거 문서: 공식 SSAFY 금융망 API 명세 (https://project.ssafy.com/docs/ssafy-finance, 로그인 필요).
> 원문 발췌: [ssafy-api-details.md](ssafy-api-details.md), API 목록: [ssafy-api-list.md](ssafy-api-list.md). 확인일: 2026-08-26.
> 이 문서는 GETIT 자동구매 설계(`docs/superpowers/specs/2026-08-25-getit-design.md`)의 결제 경계가
> 공식 제공자 계약 위에서 성립하는지 검증하고, 후속 산출물(Task 2–6)의 진행 여부를 판정한다.

## 검증 대상 API

| # | API | URL (base: `https://finopenapi.ssafy.io/ssafy/api/v1`) | Method | GETIT 용도 |
|---|---|---|---|---|
| 1 | 정기결제 등록 | `/edu/creditCard/subscriptionPayment` | POST | 자동결제 카드 등록 |
| 2 | 정기결제 즉시 결제 | `/edu/creditCard/paySubscriptionNow` | POST | 자동구매 카드 승인 |
| 3 | 정기결제 이력 조회 | `/edu/creditCard/inquireSubscriptionHistory` | POST | 승인 응답 유실 대사 |
| 4 | 정기결제 수정 | `/edu/creditCard/updateSubscription` | POST | 결제수단 수정 |
| 5 | 정기결제 취소 | `/edu/creditCard/cancelSubscription` | POST | 결제수단 해지 |
| 6 | 카드 결제 | `/edu/creditCard/createCreditCardTransaction` | POST | 수동구매·가격제안 결제 |
| 7 | 카드 결제 내역 조회 | `/edu/creditCard/inquireCreditCardTransactionList` | POST | 일반 결제 대사 |
| 8 | 카드 결제 취소 | `/edu/creditCard/deleteTransaction` | POST | 환불(원거래 취소) |
| 9 | 계좌 이체 | `/edu/demandDeposit/updateDemandDepositAccountTransfer` | POST | 판매자 정산 |
| 10 | 계좌 거래 내역 조회(단건/목록) | `/edu/demandDeposit/inquireTransactionHistory`, `.../inquireTransactionHistoryList` | POST | 정산 대사 |
| 11 | 1원 송금 | `/edu/accountAuth/openAccountAuth` | POST | 판매자 계좌 인증 |
| 12 | 1원 송금 검증 | `/edu/accountAuth/checkAuthCode` | POST | 판매자 계좌 인증 |

## 인증·공통 헤더

모든 API는 POST + JSON이며 요청 `Header` 객체를 요구한다.

| 필드 | 값·형식 | 비고 |
|---|---|---|
| apiName / apiServiceCode | 엔드포인트명과 동일 | |
| transmissionDate / transmissionTime | YYYYMMDD / HHMMSS | |
| institutionCode | `00100` 고정 | |
| fintechAppNo | `001` 고정 | |
| institutionTransactionUniqueNo | 기관거래고유번호, **요청마다 항상 새로 채번** (YYYYMMDDHHMMSS+일련 6자리 또는 20자리 난수) | 중복 시 `H1007` |
| apiKey | 앱 관리자 발급 키 | 서버 보관 |
| userKey | 사용자 키 | 사용자 귀속 API만 포함 |

응답 `Header.responseCode`는 정상 시 `H0000`, 요청 Header 필드가 그대로 echo된다. 공통 에러: `H1000`~`H1010`(H1007 = 기관거래고유번호 중복, H1009 = USER_KEY 오류), `Q1000`, `Q1001`.

## 정기결제 등록

`POST /edu/creditCard/subscriptionPayment` — 요청: `cardNo`(16, Y), `serviceId`(Y), `billingCycle`(MONTHLY/DAILY, Y), `paymentDay`(N), `startDate`(YYYYMMDD, Y), `endDate`(N). 응답 `REC`: **`subscriptionId`**(예: `SUB20260731150347067`), 마스킹 `cardNo`(예: `100576******8098`), `serviceId`, `merchantId`, `subscriptionName`, `paymentAmount`, `billingCycle`, `nextPaymentDate`, `status`(ACTIVE/PAUSED/CANCELED), `createdAt`.

- 주요 에러: `E4030` 카드 없음, `E4031` 카드 소유자 아님, `E4032` 카드 비정상, `E4034` **동일 카드·서비스의 활성 구독이 이미 존재**, `E4036` 카드 만료.
- GETIT은 결제수단 등록마다 고유한 `serviceName`으로 정기결제 서비스를 만들어(`createSubscriptionService`) 카드당 하나의 구독을 등록한다. `E4034`가 (카드, 서비스) 단위 중복을 차단하므로 등록 응답 유실 후 재시도는 "성공(미도달이었음)" 또는 "E4034(도달했음)"로 판별되고, 도달한 경우 `inquireSubscriptionList`에서 고유 `subscriptionName`으로 `subscriptionId`를 복구한다.

## 정기결제 즉시 결제

`POST /edu/creditCard/paySubscriptionNow` — 요청: `subscriptionId`(Y), **`amount`(N, 미입력 시 서비스 기본 금액 — 요청별 임의 KRW 금액 지정 가능)**, `payDate`(YYYYMMDD, N, 미입력 시 당일). 응답 `REC`: `subscriptionId`, `paidAmount`, `paymentDate`, `resultCode`(정상 `H0000`), `resultMessage`, `nextPaymentDate`.

- 주요 에러: `E4030`~`E4032`, `E4036`, `E4037` 구독 없음, `E4038` 소유자 아님, `E4046` 결제 한도 초과, `E4101` 활성 구독 아님.
- **응답에 카드 거래고유번호(transactionUniqueNo)가 없다.** 취소 대상 식별자가 반환되지 않는다.

## 정기결제 이력 조회

`POST /edu/creditCard/inquireSubscriptionHistory` — 요청: `subscriptionId`(Y). 응답 `REC.history[]`: `paymentDate`(YYYYMMDD), `paymentAmount`, `resultCode`, `retryCount`, `resultMessage`.

- 조회 전용이며 반복 호출해도 결제를 만들지 않는다.
- **이력 항목에 거래 식별자가 없다.** 상관관계 축은 (subscriptionId, paymentDate, paymentAmount)와 항목 수뿐이다. GETIT은 승인 호출 전에 같은 (구독, 결제일, 금액)의 이력 건수를 조회해 durable 마커에 스냅샷으로 저장하고, 같은 (구독, 결제일, 금액)의 승인 호출을 결과 확정 전까지 직렬화(동일 결제수단의 REQUESTED/UNKNOWN 결제 존재 시 지연)해야 유실 응답을 결정적으로 판별할 수 있다. 판별 불가 시 재승인 없이 `REVIEW_REQUIRED`로 보류한다.

## 카드 결제 취소 — 사용하지 않기로 결정한 근거

`POST /edu/creditCard/deleteTransaction` — 요청: **`cardNo`(16, Y), `cvc`(3, Y)**, `transactionUniqueNo`(Long, Y). 응답 `REC`: 원거래 정보 + `status = CANCEL`.

세 가지 문서화된 제약 때문에 GETIT은 이 API를 사용하지 않으며, **환불은 플랫폼 정산 계좌 → 구매자 인증 계좌 이체로 재설계**되었다(설계 §3.1·§14.4, 2026-08-26 개정):

- 제약 1 — **카드 원문·CVC 필수**: GETIT은 카드번호 전체와 CVC를 저장하지 않는다(설계 §3.1 고정 제약). 판매자 취소·관리자 분쟁 판정·승인 후 복구 불가 보상은 모두 구매자 부재 상태의 서버 주도 흐름이므로, GETIT이 이 API를 호출할 수단이 없다.
- 제약 2 — **정기결제 즉시 결제 건은 취소 대상 식별자 자체가 없다**: `paySubscriptionNow`와 `inquireSubscriptionHistory` 어디에도 `transactionUniqueNo`가 없고, 구독 결제가 `inquireCreditCardTransactionList`(카드번호+CVC 필요)에 나타난다는 문서 근거도 없다.
- 제약 3 — **청구서 발행 후 취소 불가**: 청구서는 매주 월요일 07:30 발행(2.8.12). 구매확정은 공연 시작 24시간 후, 분쟁·환불은 그보다 늦을 수 있어 취소 가능 기간(최대 1주)을 넘는 환불이 구조적으로 발생한다.

재설계된 환불은 정산과 동일한 `updateDemandDepositAccountTransfer` + `transactionSummary` 상관 + 거래 내역 조회 복구 메커니즘을 사용한다(아래 정산·계좌 API 계약 참조). 구매자 인증 계좌가 없으면 환불은 `REQUESTED`로 보류되고 계좌 연결(1원 인증) 후 이체한다.

## 기관거래고유번호와 중복 방지

- `institutionTransactionUniqueNo`는 클라이언트(GETIT)가 채번하며 **모든 요청에 새로운 값**을 써야 한다. 중복 값은 `H1007`로 거부된다 — 같은 번호 재전송에 의한 이중 승인 자체가 제공자 수준에서 차단된다.
- 응답 Header가 요청의 기관거래고유번호를 그대로 echo하므로 응답–요청 상관은 확정적이다. 단, **기관거래고유번호로 과거 거래를 조회하는 API는 없다** — 유실 복구는 각 도메인의 조회 API(정기결제 이력, 카드 내역, 계좌 거래 내역)로만 가능하다.
- 따라서 GETIT의 at-most-once는 제공자 same-ID replay가 아니라 애플리케이션 계약으로 달성한다: 외부 호출 전 `provider_request_id`·기관거래고유번호·`provider_request_started_at`을 커밋하고, 마커 존재 시 승인류 API를 다시 호출하지 않으며 조회로만 복구한다.

## 정산·계좌 API 계약

- **계좌 이체**: 요청에 자유 텍스트 `withdrawalTransactionSummary`/`depositTransactionSummary`(255자)를 넣을 수 있고, 이 값이 거래 내역 조회의 `transactionSummary`로 그대로 조회된다. GETIT은 정산·환불의 내부 `provider_request_id`를 summary에 기록해 **응답 유실 시 플랫폼 계좌 거래 내역(기간 조회)에서 결정적으로 원거래를 찾는다.** 응답 `REC[]`는 출금·입금 두 레그의 `transactionUniqueNo`를 반환한다. 실패 에러: `A1014` 잔액 부족, `A1016`/`A1017` 이체 한도 초과.
- **거래 내역 조회**: 목록(계좌+기간, `transactionSummary` 포함)과 단건(`transactionUniqueNo`)이 모두 있어 정산 대사와 재기동 복구가 성립한다.
- **1원 인증**: `openAccountAuth`(accountNo, authText) → 거래 내역에 `authText 인증코드` 형태로 표시, `checkAuthCode`(accountNo, authText, authCode)로 검증. `checkAuthCode`의 에러코드가 상태를 판별해 준다: `A1086` 발급 기록 없음(원 요청 미도달), `A1087` 만료, `A1088` 코드 불일치(도달함). 재송금 없이 유실 복구가 가능하다.

## GETIT 매핑

| GETIT 동작 | 제공자 API | 저장 식별자 | 유실 복구 경로 |
|---|---|---|---|
| 자동결제 카드 등록 | `createSubscriptionService` + `subscriptionPayment` | `payment_method.subscription_id` ← `REC.subscriptionId` | `E4034` + `inquireSubscriptionList`(고유 serviceName) |
| 자동구매 승인 | `paySubscriptionNow(subscriptionId, amount, payDate)` | `payment.institution_tx_id`(요청 채번), `provider_request_id` | `inquireSubscriptionHistory` — (구독, 결제일, 금액, 건수 스냅샷) 비교 |
| 수동구매·가격제안 승인 | `createCreditCardTransaction` | `REC.transactionUniqueNo` | `inquireCreditCardTransactionList`(카드번호·CVC 필요 — 사용자 결제 화면 세션에서만 가능) |
| 환불 | `updateDemandDepositAccountTransfer` (플랫폼 정산 계좌 → 구매자 인증 계좌) | `refund.provider_request_id`(summary에 기록), `REC[].transactionUniqueNo` | `inquireTransactionHistoryList` summary 매칭 (`deleteTransaction`은 사용하지 않음 — 근거 섹션 참조) |
| 결제수단 수정·해지 | `updateSubscription` / `cancelSubscription` | `subscriptionId` | 반복 호출 안전(`E4037` 이미 해지) |
| 판매자 정산 | `updateDemandDepositAccountTransfer` | `settlement.provider_request_id`(summary에 기록), `REC[].transactionUniqueNo` | `inquireTransactionHistoryList` summary 매칭 |
| 판매자 계좌 인증 | `openAccountAuth` / `checkAuthCode` | `linked_account` + `financial_operation` | `checkAuthCode` 에러코드(A1086/A1087/A1088) |

## Capability verdict

검증 결과 (각 항목의 근거 필드는 위 섹션에 인용):

CAP-01 정기결제 등록이 재사용 식별자 `REC.subscriptionId`를 반환한다 — PASS
CAP-02 `paySubscriptionNow.amount`가 요청별 임의 KRW 금액을 허용한다(미입력 시에만 기본 금액) — PASS
CAP-03 `inquireSubscriptionHistory`가 (구독, 결제일, 금액, 사전 건수 스냅샷) 축으로 불명확 요청을 대사할 수 있다. 단, 동일 축 승인의 직렬화 불변식을 애플리케이션이 강제해야 하며 판별 불가 시 REVIEW_REQUIRED로 보류한다 — PASS
CAP-04 환불 이체는 정산과 동일한 계좌 이체 API로 실행 가능하고, summary 자유 텍스트에 기록한 내부 환불 ID로 거래 내역에서 이체 반복 없이 대사할 수 있다(카드 원거래 취소는 문서화된 3중 제약으로 배제하고 환불 경계를 계좌 이체로 재설계) — PASS
CAP-05 기관거래고유번호는 GETIT 채번으로 영속 가능하고 응답 Header echo로 상관되며 중복은 H1007로 거부된다(단, 번호로 과거 거래를 조회하는 API는 없음) — PASS
CAP-06 정기결제 이력 조회는 조회 전용으로 반복 호출해도 추가 결제를 만들지 않는다 — PASS
CAP-07 구독 등록은 E4034(카드·서비스 중복 차단)와 목록 조회 조합으로, 수정·취소는 subscriptionId 재호출 안전성(E4037)으로 유실 복구가 성립한다 — PASS
CAP-08 일반 카드 결제가 영속 가능한 거래 식별자 `REC.transactionUniqueNo`를 반환해 결제 대사에 사용할 수 있다 — PASS
CAP-09 계좌 이체가 거래고유번호를 반환하고, 거래 내역 목록·단건 조회와 summary 자유 텍스트로 정산 대사·유실 복구가 성립한다 — PASS
CAP-10 1원 인증은 checkAuthCode 에러코드(A1086/A1087/A1088)로 송금 반복 없이 원 요청 도달 여부를 판별할 수 있다 — PASS
CAP-11 durable 시작 마커 이후 승인을 재전송하지 않는 애플리케이션 계약이 성립하고, 제공자 이력이 (구독, 결제일, 금액, 건수 스냅샷)으로 원 승인을 상관할 수 있다(기관거래고유번호 재사용 없음) — PASS

### 판정

최초 검증(커밋 e504d4d)에서는 환불 경계("원 카드 거래 취소")가 `deleteTransaction`의 3중 제약과 충돌해 STOP이었다. 2026-08-26 설계 개정으로 환불을 플랫폼 정산 계좌 → 구매자 인증 계좌 이체로 재설계했고(설계 §3.1·§9.1·§11·§14, plan Frozen Contracts 동시 개정), 재설계된 환불 경계는 이미 검증된 계좌 이체·거래 내역 대사 계약 위에서 성립한다. 11개 capability 전부 PASS.

VERDICT: PASS — proceed with Tasks 2–6.
