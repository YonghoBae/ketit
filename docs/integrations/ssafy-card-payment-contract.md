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
| 8 | 카드 결제 취소 | `/edu/creditCard/deleteTransaction` | POST | 미사용 — 환불은 계좌 이체로 재설계(근거 섹션 참조) |
| 9 | 계좌 이체 | `/edu/demandDeposit/updateDemandDepositAccountTransfer` | POST | 판매자 정산 |
| 10 | 계좌 거래 내역 조회(단건/목록) | `/edu/demandDeposit/inquireTransactionHistory`, `.../inquireTransactionHistoryList` | POST | 정산 대사 |
| 11 | 1원 송금 | `/edu/accountAuth/openAccountAuth` | POST | 판매자 계좌 인증 |
| 12 | 1원 송금 검증 | `/edu/accountAuth/checkAuthCode` | POST | 판매자 계좌 인증 |
| 13 | 정기결제 서비스 등록 | `/edu/creditCard/createSubscriptionService` | POST | 결제수단마다 고유 `serviceName`의 구독 서비스 생성(등록 복합 호출 1/2) |
| 14 | 정기결제 서비스 조회 | `/edu/creditCard/inquireSubscriptionService` | POST | 서비스 등록 응답 유실 시 고유 `serviceName`으로 `serviceId` 복구 |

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

### 등록은 두 호출의 복합 작업이다

GETIT의 결제수단 등록 하나는 **`SUBSCRIPTION_REGISTER` operation 아래의 두 제공자 호출**로 구성된다.

1. **`createSubscriptionService`**(2.18.8) — 결제수단마다 고유한 `serviceName`으로 정기결제 서비스를 만들고 `REC.serviceId`를 받는다. 요청은 `serviceName`, `merchantId`, `category`, `planName`, `monthlyPrice`, 선택 `logoUrl`이며 **`userKey`를 쓰지 않는다.** **응답이 유실되면 재호출하지 않는다.** 복구는 `inquireSubscriptionService`(2.18.2) 목록을 조회해 고유 `serviceName`으로 `serviceId`를 찾는 것 하나뿐이다. 목록에 있으면 원 요청이 도달한 것이고, 없으면 도달하지 않은 것이므로 조회 하나로 도달 여부와 식별자를 동시에 확정한다. 조회 전용이므로 제공자 상태를 바꾸지 않는다. (`E4102`(동일한 구독 서비스가 이미 존재)는 제공자의 중복 방지 장치로 문서화되어 있을 뿐 GETIT의 복구 단계가 아니다.)
2. **`subscriptionPayment`**(2.18.1) — 위에서 얻은 `serviceId`와 카드번호로 구독을 등록하고 `REC.subscriptionId`를 받는다.

1번은 `SUBSCRIPTION_REGISTER` 마커(`PREPARED`)의 **자식 작업**으로 기록하며 자체 기관거래고유번호를 갖는다(SEQ-04의 사전 건수 조회 자식과 같은 패턴). `REC.serviceId`는 `payment_method.subscription_service_id`에 영속하고 어떤 사용자 응답에도 나가지 않는다.

**등록 파라미터 정책(고정)**: GETIT이 만드는 구독 서비스는 `monthlyPrice = 1`(KRW 센티널), `billingCycle = MONTHLY`, `endDate` 미지정으로 등록한다. 실제 구매 금액은 언제나 `paySubscriptionNow.amount`로 요청별 지정하므로 서비스의 월 금액은 대사에 쓰이지 않는다. 그 결과 **제공자가 스스로 일으키는 월 정기 청구는 금액이 정확히 1원**이어서 대사 축(구독, 결제일, 금액)에서 기계적으로 식별·제외된다. GETIT 승인은 항상 1원보다 크기 때문이다 — 단가 1,000원 단위와 수량 1 이상에서 나오는 불변식 `payment.total_amount >= 2`(ERD §4.5)가 이를 보장한다. 월 1원의 잔여 청구가 샌드박스에 남는 것은 **수용된 한계**이며, 실제 금전 이동이 없는 교육용 금융망이므로 설계를 바꾸지 않는다.

- **중복 카드 등록은 허용되며 무해하다.** 같은 카드를 두 번 등록하면 서로 다른 `serviceName`의 서비스 두 개와 구독 두 개가 생길 뿐이다. `E4034`는 (카드, **같은** 서비스) 조합에서만 발생하는데 GETIT은 결제수단마다 새 서비스를 만들므로 이 코드는 정상 등록 흐름에서 나타나지 않으며, **유실 복구 경로에서도 사용하지 않는다.** GETIT은 같은 카드의 중복 여부를 알 수 없고(카드번호를 저장하지 않는다) 알 필요도 없다.
- `subscriptionPayment` 응답이 유실되면 **재호출하지 않고** `inquireSubscriptionList`에서 고유 `subscriptionName`(= 서비스명)으로 `subscriptionId`를 조회해 복구한다. 조회로도 판별할 수 없으면 `REVIEW_REQUIRED`로 보류한다.

## 정기결제 즉시 결제

`POST /edu/creditCard/paySubscriptionNow` — 요청: `subscriptionId`(Y), **`amount`(N, 미입력 시 서비스 기본 금액 — 요청별 임의 KRW 금액 지정 가능)**, `payDate`(YYYYMMDD, N, 미입력 시 당일). 응답 `REC`: `subscriptionId`, `paidAmount`, `paymentDate`, `resultCode`(정상 `H0000`), `resultMessage`, `nextPaymentDate`.

- 주요 에러: `E4030`~`E4032`, `E4036`, `E4037` 구독 없음, `E4038` 소유자 아님, `E4045`~`E4047`(가상카드 또는 카드 결제 한도 초과 — 원문 발췌 2.18.10의 에러 목록은 이 세 코드를 개별 설명 없이 묶어 열거한다), `E4100` 결제 주기, `E4101` 활성 구독 아님.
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
- 제약 3 — **청구서 발행 후 취소 불가**: `deleteTransaction`의 `A1058`(청구 완료된 거래내역은 취소 불가)이 문서화되어 있다. 발행 주기를 "매주 월요일 07:30"으로 보는 것은 **(원문 발췌 없음 — 공식 문서 2.8.12 설명 기반 가정)** 이다. 구매확정은 공연 시작 24시간 후, 분쟁·환불은 그보다 늦을 수 있어 취소 가능 기간을 넘는 환불이 구조적으로 발생한다. 주기 가정이 틀리더라도 제약 1·2만으로 배제 결론은 그대로 성립한다.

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
| 자동결제 카드 등록 1/2 — 서비스 생성 | `createSubscriptionService`(`monthlyPrice = 1`, `billingCycle = MONTHLY`, `endDate` 미지정) | `payment_method.subscription_service_id` ← `REC.serviceId`, `subscription_service_name` | `inquireSubscriptionService` 목록에서 고유 serviceName 조회(조회 전용, 재호출 0회) |
| 자동결제 카드 등록 2/2 — 구독 등록 | `subscriptionPayment(serviceId, cardNo, …)` | `payment_method.subscription_id` ← `REC.subscriptionId` | `inquireSubscriptionList`(고유 subscriptionName) — 재호출 없음 |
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
CAP-07 구독 등록은 목록 조회로, 수정·취소는 subscriptionId 재호출 안전성(E4037)으로 유실 복구가 성립한다 — PASS
CAP-07-a (2026-08-27 확장) 등록의 선행 호출 `createSubscriptionService`도 유실 복구가 성립한다: `inquireSubscriptionService` 목록에 고유 `serviceName`이 있는지로 원 요청 도달 여부를 판별하고 같은 조회로 `serviceId`를 복구한다. **조회 전용이며 `createSubscriptionService`를 다시 호출하지 않는다.** 원문 발췌(2.18.8·2.18.2)로 검증했다 — PASS
CAP-08 일반 카드 결제가 영속 가능한 거래 식별자 `REC.transactionUniqueNo`를 반환해 결제 대사에 사용할 수 있다 — PASS
CAP-09 계좌 이체가 거래고유번호를 반환하고, 거래 내역 목록·단건 조회와 summary 자유 텍스트로 정산 대사·유실 복구가 성립한다 — PASS
CAP-10 1원 인증은 checkAuthCode 에러코드(A1086/A1087/A1088)로 송금 반복 없이 원 요청 도달 여부를 판별할 수 있다 — PASS
CAP-11 durable 시작 마커 이후 승인을 재전송하지 않는 애플리케이션 계약이 성립하고, 제공자 이력이 (구독, 결제일, 금액, 건수 스냅샷)으로 원 승인을 상관할 수 있다(기관거래고유번호 재사용 없음) — PASS

### 판정

최초 검증(커밋 e504d4d)에서는 환불 경계("원 카드 거래 취소")가 `deleteTransaction`의 3중 제약과 충돌해 STOP이었다. 2026-08-26 설계 개정으로 환불을 플랫폼 정산 계좌 → 구매자 인증 계좌 이체로 재설계했고(설계 §3.1·§9.1·§11·§14, plan Frozen Contracts 동시 개정), 재설계된 환불 경계는 이미 검증된 계좌 이체·거래 내역 대사 계약 위에서 성립한다. 11개 capability 전부 PASS.

VERDICT: PASS — proceed with Tasks 2–6.
