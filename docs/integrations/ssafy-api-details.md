# SSAFY 금융망 API 상세 명세 발췌 (원문 증거)

> 출처: https://project.ssafy.com/docs/ssafy-finance (로그인 필요). 사용자가 2026-08-26 원문을 복사해 제공.
> GETIT 자동구매 설계 검증(Task 1)에 필요한 엔드포인트만 발췌. 공통 Header 필드는 각 예시에 포함된 형태를 기준으로 한다.
> 2026-09-02 추가분(§1.1·§1.2·§2.4.6)은 제공자 배포본 `SSAFY_교육용_금융망_API_Inferface_예제.xlsx`의 `MEMBER_01`·`MEMBER_02`·`DEMAND_DEPOSIT_06` 시트에서 옮겼다.
> 2026-09-07 추가분(§0.1·§0.2)은 같은 배포본의 `MANAGER_01`·`MANAGER_02` 시트에서 옮겼고, **실제로 호출해 응답을 확인했다**(실측과 배포본이 다른 곳은 §0.3).
> 기관거래고유번호(institutionTransactionUniqueNo): "API 요청 시 항상 새로운 번호로 임의 채번해야 함" (용어 정리). 중복 시 `H1007 기관거래고유번호가 중복된 값입니다.`

## 2.8.9 카드 결제 (createCreditCardTransaction)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/creditCard/createCreditCardTransaction` / POST

요청:

| 변수명 | 설명 | TYPE | 길이 | 필수 | 비고 |
|---|---|---|---|---|---|
| Header | 공통 | | | Y | userKey 포함 |
| cardNo | 카드번호 | String | 16 | Y | |
| cvc | 카드보안코드 | String | 3 | Y | |
| merchantId | 가맹점ID | Long | | Y | |
| paymentBalance | 거래금액 | Long | | Y | |

응답 REC:

| 변수명 | 설명 | TYPE | 필수 |
|---|---|---|---|
| transactionUniqueNo | 거래고유번호 | Long | Y |
| categoryId / categoryName | 카테고리 | String | Y |
| merchantId / merchantName | 가맹점 | | Y |
| transactionDate | 거래일자 YYYYMMDD | String | Y |
| transactionTime | 거래시각 HHMMSS | String | Y |
| paymentBalance | 거래금액 | Long | Y |

에러: H1000~H1010(헤더·기관거래고유번호), A1054 카드번호, A1055 CVC, A1056 가맹점 ID, A1057 결제 금액.

## 2.8.10 카드 결제 내역 조회 (inquireCreditCardTransactionList)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/creditCard/inquireCreditCardTransactionList` / POST

요청: Header(공통, userKey 포함), `cardNo`(16, Y), `cvc`(3, Y), `startDate`(YYYYMMDD, Y), `endDate`(YYYYMMDD, Y)

응답 REC: `cardIssuerCode`, `cardIssuerName`, `cardName`, `cardNo`, `estimatedBalance`(청구예정금액), `transactionList[]`:

```json
{
  "transactionUniqueNo": "20",
  "categoryId": "CG-3fa85f6425e811e",
  "categoryName": "주유",
  "merchantId": "1",
  "merchantName": "SK 에너지",
  "transactionDate": "20240418",
  "transactionTime": "094431",
  "transactionBalance": "1000000",
  "cardStatus": "승인",
  "billStatementsYn": "N",
  "billStatementsStatus": "미결제"
}
```

에러: H계열, A1004/A1005 조회 일자, A1054 카드번호, A1055 CVC.

## 2.8.11 카드 결제 취소 (deleteTransaction)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/creditCard/deleteTransaction` / POST
- 설명: 거래 고유번호를 이용하여 결제를 취소. **청구서가 발행된 거래는 취소 불가.**

요청: Header(공통, userKey 포함), `cardNo`(16, Y), `cvc`(3, Y), `transactionUniqueNo`(Long, Y)

응답 REC: `transactionUniqueNo`, `categoryId`, `categoryName`, `merchantId`, `merchantName`, `transactionDate`, `transactionTime`, `transactionBalance`, `status`(= `CANCEL`)

에러: H계열, A1010 거래고유번호, A1054 카드번호, A1055 CVC, A1058 청구 완료된 거래내역은 취소 불가.

## 2.9.1 1원 송금 (openAccountAuth)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/accountAuth/openAccountAuth` / POST
- 원화 수시입출금 상품에만 사용 가능. 거래 내역에 '기업명 인증코드' 형식으로 표시(예: `SSAFY 1234`).

요청: Header(공통, userKey 포함), `accountNo`(16, Y), `authText`(기업명, 20, Y)

응답 REC: `transactionUniqueNo`(Long, Y), `accountNo`(String 16, Y)

에러: H계열, A1001 은행코드, A1003 계좌번호, A1089 기업명.

## 2.9.2 1원 송금 검증 (checkAuthCode)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/accountAuth/checkAuthCode` / POST

요청: Header(공통, userKey 포함), `accountNo`(16, Y), `authText`(20, Y), `authCode`(숫자 4자리, Y)

응답 REC: `status`(`SUCCESS`/`FAIL`), `transactionUniqueNo`(Long), `accountNo`

에러: H계열, A1001, A1003, A1086 인증코드 발급 기록 없음, A1087 인증 시간 만료, A1088 인증코드 불일치, A1089 기업명, A1090 인증코드.

## 2.18.1 정기결제 등록 (subscriptionPayment)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/creditCard/subscriptionPayment` / POST

요청:

| 변수명 | 설명 | TYPE | 길이 | 필수 | 비고 |
|---|---|---|---|---|---|
| Header | 공통 요청 헤더 | Object | | Y | userKey 포함 |
| cardNo | 결제 카드번호 | String | 16 | Y | |
| serviceId | 서비스 ID | String | | Y | |
| billingCycle | 결제 주기 | String | | Y | MONTHLY, DAILY |
| paymentDay | 결제일 | String | 2 | N | 월 결제 시 사용 |
| startDate | 구독 시작일 | String | 8 | Y | YYYYMMDD |
| endDate | 구독 종료일 | String | 8 | N | 빈 문자열 가능 |

응답 REC (HTTP 201, responseCode H0000):

| 변수명 | 설명 | 필수 | 비고 |
|---|---|---|---|
| subscriptionId | 정기구독 ID | Y | 예: SUB20260731150347067 |
| cardNo | 마스킹된 결제 카드번호 | Y | 예: 100576******8098 |
| serviceId / merchantId / subscriptionName | 서비스 정보 | Y | |
| paymentAmount | 결제 금액 | Y | 숫자 문자열 |
| billingCycle / dailyAmount / paymentDay | 주기 정보 | | |
| nextPaymentDate | 다음 결제일 YYYYMMDD | Y | |
| endDate | 종료일 | N | |
| status | 정기구독 상태 | Y | ACTIVE, PAUSED, CANCELED |
| category / createdAt | | Y | |

에러: E4014 종료일<시작일, E4030 카드 없음, E4031 카드 소유자 아님, E4032 실물 카드 비정상, E4033 서비스·가맹점 없음, **E4034 동일 카드·서비스의 활성 구독이 이미 존재**, E4035 결제일 오류, E4036 카드 만료, E4039 필드 타입, E4045~E4047 가상카드, E4100 결제 주기.

## 2.18.4 정기결제 수정 (updateSubscription)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/creditCard/updateSubscription` / POST

요청: Header(userKey 포함), `subscriptionId`(Y), `cardNo`(16, N, 미입력 시 기존 유지), `paymentDay`(2, N)

응답 REC: 2.18.1과 동일 형태(수정 반영된 구독 정보).

에러: E4030~E4033, E4035, E4036, **E4037 구독을 찾을 수 없거나 이미 해지됨**, E4038 구독 소유자 아님, E4039, E4045~E4047.

## 2.18.5 정기결제 취소 (cancelSubscription)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/creditCard/cancelSubscription` / POST

요청: Header(userKey 포함), `subscriptionId`(Y)

응답 REC: 구독 정보, `status` = `CANCELED`.

에러: E4033, **E4037 구독을 찾을 수 없음**, E4038 소유자 아님, E4039.

## 2.18.3 정기결제 목록 조회 (inquireSubscriptionList)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/creditCard/inquireSubscriptionList` / POST

요청: Header(userKey 포함), `status`(N, ACTIVE/PAUSED/CANCELED)

응답 REC: `totalMonthlyAmount`, `activeCount`, `subscriptions[]`(subscriptionId, subscriptionName, paymentAmount, billingCycle, dailyAmount, nextPaymentDate, status)

## 2.18.7 정기결제 이력 조회 (inquireSubscriptionHistory)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/creditCard/inquireSubscriptionHistory` / POST

요청: Header(userKey 포함), `subscriptionId`(Y)

응답 REC `history[]`:

| 변수명 | 설명 | TYPE | 길이 | 필수 |
|---|---|---|---|---|
| paymentDate | 결제일자 YYYYMMDD | String | 8 | Y |
| paymentAmount | 결제 금액 | String | | Y |
| resultCode | 처리 결과코드 (정상 H0000) | String | | Y |
| retryCount | 재시도 횟수 | String | | Y |
| resultMessage | 처리 결과메시지 | String | | Y |

> 주의: history 항목에 거래고유번호(transactionUniqueNo)나 기관거래고유번호가 없다. 식별 가능한 축은 (subscriptionId, paymentDate, paymentAmount)뿐이다.

에러: E4037 구독 없음, E4038 소유자 아님, E4039 필드 타입.

## 2.18.8 정기결제 서비스 등록 (createSubscriptionService)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/creditCard/createSubscriptionService` / POST

요청: Header(userKey 제외), `serviceName`(Y), `merchantId`(Y), `category`(활성 카테고리 코드, Y), `planName`(Y), `monthlyPrice`(숫자 문자열, Y), `logoUrl`(N)

응답 REC: `serviceId`, `merchantId`, `serviceName`, `category`, `planName`, `monthlyPrice`, `dailyPriceSample`(월 금액÷30 반올림)

에러: E4033 가맹점 없음, E4039 필드 타입, **E4102 동일한 구독 서비스가 이미 존재**, E4104 미등록·비활성 카테고리.

## 2.18.2 정기결제 서비스 조회 (inquireSubscriptionService)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/creditCard/inquireSubscriptionService` / POST

요청: Header(userKey 제외), `category`(N)

응답 REC `services[]`: `serviceId`, `merchantId`, `serviceName`, `category`, `planName`, `monthlyPrice`

에러: E4039 필드 타입.

## 2.18.10 정기결제 즉시 결제 (paySubscriptionNow)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/creditCard/paySubscriptionNow` / POST
- 설명: 활성 정기결제를 지정일에 즉시 결제.

요청:

| 변수명 | 설명 | TYPE | 길이 | 필수 | 비고 |
|---|---|---|---|---|---|
| Header | 공통 요청 헤더 | Object | | Y | userKey 포함 |
| subscriptionId | 정기구독 ID | String | | Y | |
| amount | 결제 금액 | String | | N | **미입력 시 서비스 결제 금액** — 임의 금액 지정 가능 |
| payDate | 결제 기준일 | String | 8 | N | YYYYMMDD, 미입력 시 당일 |

응답 REC:

| 변수명 | 설명 | 필수 |
|---|---|---|
| subscriptionId | 요청한 구독 ID | Y |
| paidAmount | 결제 완료금액 | Y |
| paymentDate | 결제일자 YYYYMMDD | Y |
| resultCode | 처리 결과코드 (정상 H0000) | Y |
| resultMessage | 처리 결과메시지 | Y |
| nextPaymentDate | 다음 결제일 YYYYMMDD | Y |

> 주의: 응답에 카드 거래고유번호(transactionUniqueNo)가 없다. 취소용 식별자가 즉시 결제 응답에 포함되지 않는다.

에러: E4014, E4030~E4032, E4036, E4037 구독 없음, E4038 소유자 아님, E4039, E4045~E4047, E4100, **E4101 활성 구독이 아님**.

## 2.4.10 계좌 이체 (updateDemandDepositAccountTransfer)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/demandDeposit/updateDemandDepositAccountTransfer` / POST

요청:

| 변수명 | 설명 | TYPE | 길이 | 필수 | 비고 |
|---|---|---|---|---|---|
| Header | 공통 | | | Y | userKey 포함 |
| depositAccountNo | 입금계좌번호 | String | 16 | Y | |
| transactionBalance | 거래금액 | Long | | Y | |
| withdrawalAccountNo | 출금계좌번호 | String | 16 | Y | 원화 계좌만 |
| depositTransactionSummary | 거래 요약내용(입금계좌) | String | 255 | N | 자유 텍스트 |
| withdrawalTransactionSummary | 거래 요약내용(출금계좌) | String | 255 | N | 자유 텍스트 |

응답 REC (거래목록, 출금·입금 두 레그):

| 변수명 | 설명 | TYPE | 필수 |
|---|---|---|---|
| transactionUniqueNo | 거래고유번호 | Long | Y |
| accountNo | 계좌번호 | String 16 | Y |
| transactionDate | 거래일자 YYYYMMDD | String | Y |
| transactionType / transactionTypeName | 거래유형 (1 입금이체 / 2 출금이체) | String | Y |
| transactionAccountNo | 상대 계좌번호 | String 16 | Y |

에러: H계열, A1003 계좌번호, A1011 거래금액, A1014 잔액 부족, A1016 1회 한도 초과, A1017 1일 한도 초과, A1018 요약내용 길이.

> **실측 정정 (2026-09-08).** `transactionBalance`는 표에 `Long`으로 적혀 있으나 **실제 API는 문자열만 받는다.** 숫자로 보내면 `400 Q1001 요청 본문의 형식이 잘못되었습니다`로 거절된다. 같은 요청에서 `"1000"`으로 바꾸면 `H0000`이다. 계좌 입금(`updateDemandDepositAccountDeposit`)도 동일했다 — 금액 필드 전반의 규칙으로 보인다. 구현은 `SsafyBankTransferGateway`가 `String.valueOf(amount)`로 싣는다(`S15P21B105-106`).

## 2.4.12 계좌 거래 내역 조회 (inquireTransactionHistoryList)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/demandDeposit/inquireTransactionHistoryList` / POST

요청: Header(userKey 포함), `accountNo`(16, Y), `startDate`(YYYYMMDD, Y), `endDate`(YYYYMMDD, Y), `transactionType`(M 입금/D 출금/A 전체, Y), `orderByType`(ASC/DESC, N)

응답 REC: `totalCount`, `list[]`: `transactionUniqueNo`, `transactionDate`, `transactionTime`, `transactionType`(1/2), `transactionTypeName`, `transactionAccountNo`(상대 계좌), `transactionBalance`, `transactionAfterBalance`, `transactionSummary`(255, 요청 시 넣은 자유 텍스트가 그대로 조회됨), `transactionMemo`

## 2.4.13 계좌 거래 내역 조회 단건 (inquireTransactionHistory)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/demandDeposit/inquireTransactionHistory` / POST

요청: Header(userKey 포함), `accountNo`(16, Y), `transactionUniqueNo`(Long, Y)

응답 REC: 2.4.12의 list 항목과 동일 필드 단건.

에러: H계열, A1003 계좌번호, A1010 거래고유번호.

## 2.9.x 참고 — 1원 인증 검증 에러의 상태 판별력

`checkAuthCode` 에러코드: A1086 인증코드 발급 기록이 없습니다 / A1087 인증 시간이 만료되었습니다 / A1088 인증코드가 일치하지 않습니다. → 1원 송금 요청의 응답 유실 시 `checkAuthCode` 호출 결과로 원 요청 도달 여부를 비변경 방식으로 판별 가능(A1086 = 미도달, A1087/A1088/SUCCESS = 도달).

## 0.1 API KEY 발급 (issuedApiKey)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/app/issuedApiKey` / POST
- 개발 URL: `https://ssafy-dev.maum.ai/ssafy/api/v1/edu/app/issuedApiKey`
- **공통 Header를 받지 않고 인증 헤더도 없다.** `/edu/` 아래이지만 `Header` 객체를 쓰지 않는다.
- 설명: "OPEN API를 사용하기 전 API KEY를 발급 받는 API 입니다. 발급받은 API 키를 통해 관리자는 앱을 생성합니다."

요청: `managerId`(String 30, Y, 이메일 형식)

```json
{ "managerId": "ssafy@ssafy.co.kr" }
```

응답: `managerId`(30), `apiKey`(32, 하이픈 없는 UUID), `creationDate`(8), `expirationDate`(8)

```json
{
  "managerId": "ssafy@ssafy.co.kr",
  "apiKey": "84711cec18cf4d52b2dbfbf03f20f17b",
  "creationDate": "20240415",
  "expirationDate": "20250415"
}
```

**유효기간은 발급일로부터 1년이다.** 만료되면 `E3003`이 되고 재발급도 막힌다(§0.2).

에러: `E3000` 이미 존재하는 관리자ID입니다 / `E3002` 관리자 ID가 유효하지 않습니다 / `A1085` 등록되지 않은 교육생 이메일입니다 / `Q1000`, `Q1001`.

**등록된 교육생 이메일만 통한다.** 임의 이메일은 400 `A1085`다. SSAFY에 등록된 본인 계정 이메일을 쓴다.

**이 호출은 비파괴적이다.** 이미 발급된 이메일이면 `E3000`을 주고 기존 키를 바꾸지 않는다. 그래서 항상 이것을 먼저 부르고, `E3000`이 나오면 **재발급(§0.2)을 하지 말고 기존 키를 찾아 쓴다.**

## 0.2 API KEY 재발급 (reIssuedApiKey)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/app/reIssuedApiKey` / POST
- 개발 URL: `https://ssafy-dev.maum.ai/ssafy/api/v1/edu/app/reIssuedApiKey`
- 요청·응답 형태는 §0.1과 같다.
- 설명: "현재 사용 중인 API KEY를 확인하거나, 필요한 경우 새로운 API KEY를 생성할 수 있습니다. 기존 API KEY는 더 이상 사용되지 않습니다."

**기존 키를 무효화한다.** 같은 이메일로 발급된 키를 쓰는 사람이 있으면 그 사람이 깨진다. 협의 없이 부르지 않는다.

에러: `E3001` 존재하지 않는 관리자ID입니다 / `E3002` 관리자 ID가 유효하지 않습니다 / `E3003` 현재 사용중인 API KEY가 만료되어 재발급이 불가합니다 / `Q1000`, `Q1001`.

## 0.3 참고 — 배포본과 실측이 다른 곳

§0.1을 실제로 호출해 확인한 결과 배포본(2024.02.13 작성)과 두 곳이 달랐다. **실측값을 정본으로 적었다.**

| 항목 | 배포본 | 실측 |
|---|---|---|
| 미등록 이메일 오류 | `A1080` "등록되지 않은 관리자 이메일입니다." | `A1085` "등록되지 않은 교육생 이메일입니다." (HTTP 400) |
| `apiKey` 길이 | String 40, 비고 "UUID 40" | 32자. 하이픈 없는 UUID |

`userKey`(§1.1)는 하이픈이 있는 36자 UUID인데 `apiKey`는 하이픈이 없다. 두 값의 형태가 다르다.

## 0.4 참고 — `apiKey`와 `userKey`는 다른 층이다

| 값 | 단위 | 얻는 곳 | 실리는 곳 |
|---|---|---|---|
| `apiKey` | 관리자(교육생) 이메일당 1개 | §0.1 | 모든 요청. `/edu/` API는 공통 `Header` 안에, §1.1·§1.2는 본문에 |
| `userKey` | 사용자 1명당 1개 | §1.1·§1.2 | 사용자 귀속 API의 공통 `Header` |

`apiKey`가 이메일당 1개이므로, 팀원이 각자 발급받으면 각자 다른 키를 쓴다. 그 경우 키별로 계정·계좌 데이터가 격리되는지는 확인되지 않았다 — 데모용 판매자 계좌 시드를 누가 어느 키로 만드는지가 여기 걸린다(`S15P21B105-22`의 미확인 사항).

## 1.1 계정 생성 (member)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/member` / POST
- **공통 Header를 받지 않는다.** `/edu/` 접두사도 없다.
- 설명: "앱을 이용하기 위한 사용자 회원가입 API 입니다. 회원가입을 통해 사용자 계정을 생성합니다."

요청: `apiKey`(String 10, Y), `userId`(String 40, Y, 이메일 형식)

```json
{ "apiKey": "8644e48ee75740469ef8b5214499e5f7", "userId": "test@ssafy.co.kr" }
```

응답: `userId`(40), `username`(10, 이메일 주소의 사용자명(@ 앞)에 해당), `institutionCode`(40, `00100` 고정), `userKey`(60, 랜덤 UUID), `created`, `modified`

```json
{
  "userId": "test@ssafy.co.kr",
  "userName": "test",
  "institutionCode": "00100",
  "userKey": "cf1d49ba-663b-495d-9227-fc2643aa7c5e",
  "created": "2024-03-04T12:41:30.921299+09:00",
  "modified": "2024-03-04T12:41:30.921295+09:00"
}
```

에러: `E4001` 빈 데이터이거나 형식에 맞지 않는 데이터입니다 / `E4002` 이미 존재하는 ID입니다 / `E3003` 현재 사용중인 API KEY가 만료되어 재발급이 불가합니다 / `E4004` 존재하지 않는 API KEY입니다 / `Q1000`, `Q1001`.

## 1.2 계정 조회 (member/search)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/member/search` / POST
- **공통 Header를 받지 않는다.**
- 설명: "앱에 등록된 사용자의 정보를 조회합니다. 입력 파라미터(userId)와 정확히 일치하는 결과만 조회합니다."

요청: `apiKey`(10, Y), `userId`(40, Y)

응답: §1.1과 동일 필드(`userKey` 포함).

에러: `E4001` / `E4004` 존재하지 않는 ID입니다·존재하지 않는 API KEY입니다 / `Q1000`, `Q1001`.

## 2.4.6 예금주 조회 (inquireDemandDepositAccountHolderName)

- URL: `https://finopenapi.ssafy.io/ssafy/api/v1/edu/demandDeposit/inquireDemandDepositAccountHolderName` / POST

요청: Header(공통, userKey 포함), `accountNo`(16, Y, 외화 계좌 가능)

응답 REC: `bankCode`(String 3, Y), `bankName`(String 20, Y), `accountNo`(String 16, Y), `userName`(예금주명, String 50, Y), `currency`(String 8, Y)

## 1.x 참고 — userKey 발급 흐름

`API+플로우.pdf` 2쪽 업무흐름도 원문:

> 1. 교육생은 API KEY 발급을 통해 apiKey를 발급받아 개발 앱에 설정합니다.
> 2. 사용자는 앱을 접속하여 계정을 생성합니다.
> 3. 상품을 등록 또는 조회하여 계좌를 생성합니다. (상품 조회는 계정을 생성하지 않아도 확인 가능)
> 4. 생성된 계좌를 통해 조회, 입급, 출금, 이체를 진행할 수 있습니다.

흐름도의 앱 측 단계에 **"사용자 정보 + userKey 관리"**가 명시돼 있다. 사용자 귀속 API의 `userKey`는 사용자마다 발급받아 앱이 보관하는 값이며, 플랫폼 계정 하나로 대체하도록 설계된 값이 아니다.

## 공통 Header (예시 기준)

요청 Header: `apiName`, `transmissionDate`(YYYYMMDD), `transmissionTime`(HHMMSS), `institutionCode`("00100" 고정), `fintechAppNo`("001" 고정), `apiServiceCode`, `institutionTransactionUniqueNo`(항상 신규 채번, 20자리), `apiKey`, `userKey`(사용자 귀속 API만).

응답 Header: `responseCode`(정상 `H0000`), `responseMessage`, 이하 요청 echo.

공통 에러: H1000~H1010 (H1007 = 기관거래고유번호 중복, H1009 = USER_KEY 오류), Q1000 기타, Q1001 본문 형식 오류.
