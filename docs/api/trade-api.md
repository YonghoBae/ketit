# 거래 API 명세

돈이 오가는 경로 전체를 담는다 — 결제수단, 자동구매, 매물 구매, 주문, 분쟁, 관리자 대사.

> 파생 원본: `docs/superpowers/specs/2026-08-25-getit-design.md` (§§1–15)
> 제공자 계약: `docs/integrations/ssafy-card-payment-contract.md` (VERDICT: PASS, 2026-08-26)
> 요구사항: `docs/requirements/automatic-purchase-requirements.md` (45개 `AP-*` ID), `docs/requirements/escrow-order-requirements.md` (27개 `ESCROW-*` ID)
> ERD: `docs/erd/getit-erd.md` (엔터티·컬럼·제약·전이표의 정본)
> 작성일: 2026-08-26. 이 문서의 메서드·경로·필드명·오류코드는 시퀀스 다이어그램이 참조하는 정본이다.

## 목차

- [0. 표기 규약과 범위](#0-표기-규약과-범위)
- [1. 공통 규약](#1-공통-규약)
- [2. 결제수단·연결계좌 API](#2-결제수단연결계좌-api)
  - [POST /api/payment-methods/automatic](#post-apipayment-methodsautomatic)
  - [GET /api/payment-methods](#get-apipayment-methods)
  - [PATCH /api/payment-methods/{paymentMethodId}](#patch-apipayment-methodspaymentmethodid)
  - [DELETE /api/payment-methods/{paymentMethodId}](#delete-apipayment-methodspaymentmethodid)
  - [POST /api/linked-accounts](#post-apilinked-accounts)
  - [POST /api/linked-accounts/{linkedAccountId}/verify](#post-apilinked-accountslinkedaccountidverify)
- [3. 자동구매 에이전트 API](#3-자동구매-에이전트-api)
  - [POST /api/automatic-purchases](#post-apiautomatic-purchases)
  - [GET /api/automatic-purchases](#get-apiautomatic-purchases)
  - [GET /api/automatic-purchases/{agentId}](#get-apiautomatic-purchasesagentid)
  - [PATCH /api/automatic-purchases/{agentId}](#patch-apiautomatic-purchasesagentid)
  - [POST /api/automatic-purchases/{agentId}/extend](#post-apiautomatic-purchasesagentidextend)
  - [DELETE /api/automatic-purchases/{agentId}](#delete-apiautomatic-purchasesagentid)
  - [POST /api/automatic-purchases/{agentId}/recreate](#post-apiautomatic-purchasesagentidrecreate)
- [4. 구매·주문·결제 API](#4-구매주문결제-api)
  - [POST /api/listings/{listingId}/purchase](#post-apilistingslistingidpurchase)
  - [POST /api/price-offers/{priceOfferId}/purchase](#post-apiprice-offerspriceofferidpurchase)
  - [GET /api/orders/{orderId}](#get-apiordersorderid)
  - [GET /api/payments/{paymentId}](#get-apipaymentspaymentid)
  - [POST /api/orders/{orderId}/ticket-sent](#post-apiordersorderidticket-sent)
  - [POST /api/orders/{orderId}/confirm](#post-apiordersorderidconfirm)
  - [POST /api/orders/{orderId}/cancel](#post-apiordersorderidcancel)
  - [POST /api/orders/{orderId}/disputes](#post-apiordersorderiddisputes)
- [5. 관리자 API](#5-관리자-api)
  - [GET /api/admin/payments/review-required](#get-apiadminpaymentsreview-required)
  - [POST /api/admin/payments/{paymentId}/reconcile](#post-apiadminpaymentspaymentidreconcile)
  - [POST /api/admin/disputes/{disputeId}/resolve](#post-apiadmindisputesdisputeidresolve)
  - [POST /api/admin/settlements/{settlementId}/reconcile](#post-apiadminsettlementssettlementidreconcile)
  - [POST /api/admin/refunds/{refundId}/reconcile](#post-apiadminrefundsrefundidreconcile)
- [6. 추적성](#6-추적성)

## 0. 표기 규약과 범위

- 경로는 `### METHOD /api/...` 형태의 제목 한 줄로 시작한다. 이 문서가 정의하는 사용자·관리자 엔드포인트는 정확히 26개다.
- 식별자·필드명·enum은 영문, 설명은 한국어다. JSON 필드는 `camelCase`이고 ERD 컬럼은 `snake_case`다. 대응은 §1.9의 매핑 규칙 하나로 고정한다.
- 상태·enum 값 집합은 요구사항 §3에 동결된 목록뿐이다. 이 문서는 새 상태를 만들지 않는다.
- 스케줄러·복구 서비스가 수행하는 동작은 엔드포인트가 아니다. §6.2의 내부 트리거 표에 `내부`로 표기하고 HTTP 경로를 부여하지 않는다.
- 자동구매 범위 밖(채팅, 리뷰, 검색, 챗봇, 매물 등록·수정, 가격제안 생성·수락)은 이 문서가 정의하지 않는다. 다만 매물 행 잠금 경쟁과 예약 만료는 자동구매 매칭과 같은 경계를 공유하므로 §4·§5에서 그 상호작용만 규정한다.

---

## 1. 공통 규약

### 1.1 인증·인가 (Frozen Contracts 원문)

> - Authentication: `Authorization: Bearer <access-token>`.
> - A `USER` accesses only owned resources; `ADMIN` accesses reconciliation and dispute-resolution endpoints.

모든 엔드포인트는 `Authorization: Bearer <access-token>`을 요구한다. 토큰이 없거나 유효하지 않으면 `401 UNAUTHENTICATED`다.

각 엔드포인트는 **소유 조건(ownership predicate)** 을 명시한다. 소유 조건을 만족하지 않는 접근은 `403 FORBIDDEN`이다 — 존재를 은닉하지 않는다. 역할이 부족한 접근(`USER`가 `/api/admin/**` 호출)도 `403 FORBIDDEN`이다. 즉 **역할 불일치도 소유 불일치도 403**이고, `404`는 누구에게도 존재하지 않는 리소스와 아예 없는 기능에만 쓴다.

> 오류 코드 규율의 정본은 `docs/requirements/escrow-order-requirements.md` §1.2다(타인 소유 리소스에 대한 행위 → 403, 존재 은닉 금지). 이 문서는 그 규율을 따른다.

### 1.2 시각·금액 (Frozen Contracts 원문)

> - Currency amounts: non-negative integer KRW.
> - Timestamps: ISO-8601 with `+09:00` API offsets; MySQL `DATETIME(6)` stores normalized UTC and the application converts with `Asia/Seoul`.
> - Primary keys: `BIGINT` auto-increment, except external and idempotency identifiers which are `VARCHAR`.

- 요청·응답의 모든 시각은 ISO-8601 `+09:00`이다(예: `2026-08-26T18:00:00+09:00`). 저장은 UTC `DATETIME(6)`이며 변환 기준은 `Asia/Seoul`이다.
- 모든 금액은 음이 아닌 정수 KRW이며 소수점·통화기호·구분기호를 쓰지 않는다.
- 배송비는 선택된 거래방식이 `SHIPPING`일 때 정확히 3000, 그 외 0이다. 플랫폼 수수료는 0원이므로 수수료 필드를 두지 않는다.
- 총액은 항상 `unitPrice × quantity + shippingFee`다.

### 1.3 커서 페이지네이션 (Frozen Contracts 원문)

> - Pagination: cursor-based, default 20, maximum 100.

목록 엔드포인트는 `cursor`(불투명 문자열, 생략 가능)와 `limit`(기본 20, 최대 100)을 받는다. `limit > 100`이나 정수가 아닌 값은 `422 VALIDATION_FAILED`다. 해석할 수 없는 `cursor`는 `400 MALFORMED_REQUEST`다.

```json
{
  "items": [],
  "nextCursor": "eyJjcmVhdGVkQXQiOiIyMDI2LTA4LTI2VDE3OjQwOjEyKzA5OjAwIiwiaWQiOjQ4MjF9",
  "hasNext": true
}
```

`nextCursor`는 마지막 항목의 `(created_at, id)`를 인코딩한 값이며 `hasNext = false`일 때 `null`이다. 정렬은 각 목록 엔드포인트가 명시하고, 동일 `created_at`은 항상 `id`로 결정한다.

### 1.4 정수 `version`과 동시 수정 (Frozen Contracts 원문)

> - Mutation concurrency: integer `version`; mismatch returns HTTP 409 `VERSION_CONFLICT`; success increments `version`.
> - New mutable rows start at version 0. Payment-method, agent, order, and dispute mutations require `version`; commands that create settlement or refund require both `version` and `Idempotency-Key`.

- `version`을 가진 리소스는 `listing`, `agent`, `payment_method`, `order`, `dispute`다. 새 행은 `version = 0`으로 시작하고 성공한 변경마다 1 증가한다.
- 변경 요청은 클라이언트가 읽은 `version`을 본문에 포함한다. 본문이 없는 `DELETE`는 필수 쿼리 파라미터 `?version=`으로 같은 값을 보낸다.
- 불일치는 `409 VERSION_CONFLICT`이며 **어떤 상태도 바꾸지 않는다**.
- `payment`·`settlement`·`refund`·`financial_operation`·`linked_account`는 사용자가 상태를 직접 바꾸는 리소스가 아니므로 `version`이 없다. 이들을 만들거나 확정하는 명령은 `Idempotency-Key`로 보호하고, 함께 상태가 바뀌는 versioned 소유 리소스의 `version`을 요구한다(§1.6).

### 1.5 `Idempotency-Key` (Frozen Contracts 원문)

> - Financial mutations require `Idempotency-Key`. Persist its request fingerprint and response; replay the original response for the same payload and return HTTP 409 `IDEMPOTENCY_KEY_REUSED` for a different payload.
> - Idempotency scope is `(authenticated user, method, path, resource)`. Fingerprint method, path, and body; persist the original user-safe status, headers, and response body and replay it before version/state checks.

- 멱등 범위는 `(인증 사용자, 메서드, 정규 라우트 템플릿, 리소스 스코프 키)`다. 저장은 `idempotency_record`이며 유니크 제약은 `ux_idempotency_scope (owner_user_id, method, route_template, resource_scope_key, key)`다.
- `resource_scope_key`는 항상 non-null이다. 기존 리소스는 `<RESOURCE_TYPE>:<id>`(예: `ORDER:9107`), 생성 명령은 `CREATE:<정규 라우트 템플릿>`(예: `CREATE:/api/automatic-purchases`)다.
- 지문은 메서드·정규 경로·본문의 SHA-256이다. 같은 키·같은 지문은 저장된 원 응답(상태코드·사용자 안전 헤더·본문)을 그대로 재생하고, 같은 키·다른 지문은 `409 IDEMPOTENCY_KEY_REUSED`다.
- **재생은 `version`·상태 검사보다 앞선다.** 따라서 이미 성공한 요청의 재전송은 `VERSION_CONFLICT`나 상태 충돌이 아니라 원 응답을 받는다.
- 같은 키의 요청이 아직 처리 중이면 `409 IDEMPOTENCY_REQUEST_IN_PROGRESS`다. 클라이언트는 잠시 후 같은 키로 재시도한다.
- **2xx와 4xx 응답만 저장한다.** 5xx와 미확정(`PROVIDER_RESULT_UNKNOWN`) 응답은 저장하지 않는다. 같은 키로 다시 들어온 요청은 저장된 응답이 없으므로 핸들러를 다시 타지만, 그때 이미 존재하는 `financial_operation` 마커를 발견하고 **조회 전용 복구 경로로만** 진행한다(§1.7). 미확정 응답이 mutation 재전송을 유발하는 경로는 없다.
- `Idempotency-Key`는 최대 200자 문자열이다. 필수인 엔드포인트에서 누락하면 `400 MALFORMED_REQUEST`(`code = IDEMPOTENCY_KEY_REQUIRED`)다.

### 1.6 `version` / `Idempotency-Key` 요구 매트릭스

| 명령 종류 | `version` | `Idempotency-Key` | 근거 |
|---|---|---|---|
| 결제수단·에이전트·주문·분쟁의 상태 변경 | 필수 | 외부 호출을 유발할 때만 필수 | Frozen Contracts, AP-REG-004·AP-REG-005 |
| 결제수단·연결계좌의 제공자 변경 호출(등록·수정·해지·1원 인증) | 결제수단은 필수, 연결계좌는 없음 | 필수 | AP-REG-008 |
| 에이전트 생성·재생성 | 없음(새 행) | 필수 | ERD §4.2(`CREATE:` 스코프) |
| 매물 구매·제안가 결제 | 없음 | 필수 | AP-PAY-009 |
| settlement 또는 refund를 만드는 명령 | 소유 `order`의 `version` 필수 | 필수 | Frozen Contracts |
| 금융 대사(payment·settlement·refund reconcile) | **소유 애그리게이트 루트의 `version` 필수(stale-read 가드)** | 필수 | Frozen Contracts, AP-REC-001·AP-ORDER-008 |

`payment`·`settlement`·`refund`는 `version`이 없으므로, 대사 명령은 그 금융 행이 매달린 **소유 애그리게이트 루트**(`` `order` `` 또는 `listing`)의 `version`을 함께 받는다. 목적은 그 행을 잠그는 것이 아니라 **관리자가 낡은 화면을 보고 판정하는 것을 막는 stale-read 가드**다. 값이 다르면 관리자가 본 뒤 무언가 바뀐 것이므로 `409 VERSION_CONFLICT`로 되돌려 다시 읽게 한다.

| 대사 대상 | 요구 필드 | 애그리게이트 루트 | 루트 `version` 증가 여부 |
|---|---|---|---|
| `payment` | `listingVersion` | `payment.listing_id`의 `listing`(`SOLD` 또는 `AVAILABLE`로 전이) | 증가(루트가 실제로 전이) |
| `settlement` | `orderVersion` | `settlement.order_id`의 `` `order` `` | **증가하지 않음** — 주문은 `CONFIRMED`에 머물고 값은 확인(assert)에만 쓴다 |
| `refund` (`order_id` non-null) | `orderVersion` | `refund.order_id`의 `` `order` ``(`CANCELLED`/`REFUNDED`로 전이) | 증가(루트가 실제로 전이) |
| `refund` (`cause = APPROVAL_COMPENSATION`, `order_id` NULL) | `listingVersion` | `payment.listing_id`의 `listing`(`AVAILABLE`로 전이) | 증가(루트가 실제로 전이) |

`payment` 대사는 `listing`과 함께 `agent`도 전이시키지만 `agentVersion`은 요구하지 않는다. 그 에이전트는 `PAYMENT_PENDING`이라 사용자 변경 경로가 모두 막혀 있고(`409 AGENT_NOT_MUTABLE`), 유일한 경쟁자인 매칭·복구 경로는 같은 매물 행 잠금을 지나므로 `listingVersion` 가드가 그 경쟁까지 덮는다. 토큰을 하나 더 요구할 실익이 없다.

### 1.7 제공자 호출과 `financial_operation` 마커 (Frozen Contracts 원문)

> - `provider_request_id` is a GETIT-generated immutable UUID identifying one financial operation. `institution_tx_id` is the provider envelope ID sent on the original authorization and is never reused. Every history or cancellation call uses a fresh provider-required institution transaction ID while carrying the provider's documented original-transaction lookup/cancellation identifier. `provider_transaction_id` stores that returned identifier when found.
> - Every provider-changing call—including subscription register/update/cancel and one-won account verification—first creates a durable `financial_operation` marker. It stores owner, operation type, internal request ID, original-call institution transaction ID, start time, provider transaction ID, and status. After start, retry uses a verified provider lookup/idempotency mechanism only.
> - Financial-operation transitions are `PREPARED → STARTED → SUCCEEDED|FAILED|UNKNOWN`, `UNKNOWN → SUCCEEDED|FAILED|REVIEW_REQUIRED`, and `REVIEW_REQUIRED → SUCCEEDED|FAILED` by an administrator. Only PREPARED may issue the original mutation; STARTED and later may only create a child lookup/cancel operation permitted by the owner workflow.

제공자를 변경하는 모든 엔드포인트는 아래 순서를 지킨다. 이 순서를 지키지 않는 구현은 이 명세를 위반한다.

1. 소유 도메인 행을 커밋한다(예: `subscription_id`가 NULL인 `payment_method`).
2. `financial_operation`을 `PREPARED`로 커밋한다. `provider_request_id`(UUID)와 `institution_tx_id`(제공자 요구 형식의 **20자리 난수, 요청마다 새로 채번**)를 이때 배정한다. 원 mutation은 `parent_operation_id = NULL`이다.
3. `request_started_at`을 커밋해 `STARTED`로 만든 **직후에만** 외부 호출을 발행한다. 외부 호출은 DB 트랜잭션 밖이다.
4. 응답에 따라 `SUCCEEDED`·`FAILED`·`UNKNOWN`을 기록한다.
5. `STARTED` 이후 이 작업으로 할 수 있는 일은 **자식 작업 생성뿐**이다. 자식은 원 작업을 `parent_operation_id`로 참조하고 새 `institution_tx_id`와 자체 시작 마커를 쓴다. 허용되는 자식은 세 가지다.
   - 조회(`HISTORY_LOOKUP`)
   - 소유 워크플로가 허용하는 **효과 멱등 재호출**. 두 가지뿐이다.
     - 해지 재호출(새 `PREPARED` `SUBSCRIPTION_CANCEL`, `E4037`이 기해지를 확인)
     - 카드 교체 재호출(새 `PREPARED` `SUBSCRIPTION_UPDATE`, 같은 `subscriptionId` + 같은 `cardNo`. 같은 카드로의 교체는 무연산이므로 새 변경을 만들지 않는다). 각각 **최대 1회**이며 그래도 판별 불가면 `REVIEW_REQUIRED`다
   - 명확히 `FAILED`로 확정된 정산·환불 이체의 재시도(새 `PREPARED` `ACCOUNT_TRANSFER`)
6. 원 작업은 어떤 경우에도 재전송하지 않는다. 반복 조회로도 판별할 수 없으면 `REVIEW_REQUIRED`로 보류하고 관리자가 해소한다.

`operation_type`은 `SUBSCRIPTION_REGISTER`, `SUBSCRIPTION_UPDATE`, `SUBSCRIPTION_CANCEL`, `ACCOUNT_AUTH_OPEN`, `ACCOUNT_AUTH_CHECK`, `CARD_AUTHORIZE`, `ACCOUNT_TRANSFER`, `HISTORY_LOOKUP` 여덟 개다. **카드 거래 취소 operation은 존재하지 않는다.** 환불은 `owner_type = REFUND` + `ACCOUNT_TRANSFER`이며 어떤 경로에서도 `deleteTransaction`을 호출하지 않는다(제공자 계약의 3중 제약: 카드 원문·CVC 필수, 정기결제 즉시 결제의 취소 식별자 부재, 청구서 발행 후 취소 불가).

`institution_tx_id`는 항상 새로 채번하는 20자리 난수 형식이다. 날짜를 박아 넣는 형식은 쓰지 않는다. 중복은 제공자가 `H1007`로 거부하므로 같은 번호 재전송에 의한 이중 승인은 제공자 수준에서도 차단된다.

### 1.8 비노출 규칙 (Frozen Contracts 원문)

> - Provider raw payloads, full card numbers, CVC, institution credentials, and internal subscription identifiers never appear in user-facing responses.

어떤 사용자·관리자 응답에도 나가지 않는 값이다.

| 값 | 위치 |
|---|---|
| 카드번호 전체·CVC | 요청 본문으로만 받고 저장·응답·로그에 남기지 않는다 |
| 정기결제 식별자·서비스명·서비스 ID | `payment_method.subscription_id`, `subscription_service_name`, `subscription_service_id` |
| 기관거래고유번호·내부 요청 ID·제공자 거래 식별자 | `payment`·`settlement`·`refund`·`financial_operation`의 `institution_tx_id`, `provider_request_id`, `provider_transaction_id` |
| 대사 내부 축 | `payment.provider_pay_date`, `history_count_snapshot`, `unknown_since`, `provider_request_started_at` |
| 1원 인증 값 | `authText`(서비스 상수), `authCode`(사용자 입력) — 저장하지 않고 응답에도 넣지 않는다 |
| 제공자 원문 payload·응답코드 | 사용자 메시지는 GETIT 오류코드와 행동 안내로만 구성한다 |
| 해지 요청 시각 | `payment_method.revocation_requested_at`. 사용자에게는 파생 값 `revocation`(`NONE`·`DEFERRED`·`COMPLETED`)만 노출한다 |
| 파일 경로 | `dispute_evidence.file_path` |

관리자 응답에는 대사 근거로 `financial_operation.id`를 `operationRef`로 노출한다. 이 값은 관리자 콘솔이 서버 측에서 이력을 조회하는 데 쓰는 불투명 참조이며 제공자 식별자가 아니다.

### 1.9 필드명 매핑

JSON `camelCase`는 ERD `snake_case` 컬럼과 1:1로 대응한다(`maxUnitPrice` ↔ `max_unit_price`). 예외는 하나뿐이며 ERD §3.10이 정본으로 지정했다.

| JSON | 컬럼 | 비고 |
|---|---|---|
| `unitPrice`(주문) | `` `order`.price `` | 컬럼 정본은 `price`, API 표기는 `unitPrice` |
| `maskedNumber` | `payment_method.masked_number` | 마스킹 카드번호 |
| `maskedAccountNo` | `linked_account.account_no`의 마스킹 파생 | 원문 계좌번호는 노출하지 않는다 |

### 1.10 오류 응답

```json
{
  "code": "PAYMENT_METHOD_INVALID",
  "message": "자동결제 카드를 다시 확인해 주세요.",
  "fieldErrors": []
}
```

`fieldErrors`는 값 검증 실패에서만 채운다.

```json
{
  "code": "VALIDATION_FAILED",
  "message": "입력값을 확인해 주세요.",
  "fieldErrors": [
    { "field": "expiresAt", "code": "EXPIRES_AT_OUT_OF_RANGE", "message": "만료시각은 현재부터 24시간 이내이고 공연 마지막 회차 시작시각보다 앞서야 합니다." },
    { "field": "maxFrontNumber", "code": "FRONT_NUMBER_REQUIRES_SEAT_TYPE", "message": "앞번호 상한은 좌석유형을 선택했을 때만 입력할 수 있습니다." }
  ]
}
```

### 1.11 HTTP 상태 코드 규율 (Frozen Contracts 원문)

> - Error statuses: 400 malformed, 401 unauthenticated, 403 forbidden, 404 absent, 409 state/version/idempotency conflict, 422 domain validation, 429 throttled, 5xx server/provider failure.

| 코드 | 의미 | 이 명세에서의 판단 기준 |
|---|---|---|
| 200 | 성공 | 상태 변경·조회 성공 |
| 201 | 생성 | 새 행 생성(결제수단, 연결계좌, 에이전트, 주문) |
| 202 | 접수 | 카드 승인 응답이 불명확해 결과가 아직 확정되지 않음. 202를 반환하는 두 경로(수동구매·제안가 결제)는 §4.3에 따라 같은 결과 트랜잭션에서 `REVIEW_REQUIRED`까지 전이하므로 응답 스냅샷은 `paymentState = UNDER_REVIEW`다 |
| 400 | 형식 오류 | JSON 파싱 실패, 필수 헤더 누락, 커서 해석 실패 |
| 401 | 미인증 | 토큰 없음·만료 |
| 403 | 권한 없음 | 역할 불일치(`USER`의 `/api/admin/**` 접근), 소유 조건 불일치(타인 소유 리소스에 대한 행위) |
| 404 | 부재 | 누구에게도 존재하지 않는 리소스, **존재하지 않는 기능**(부분 구매, 에이전트 일시정지, 권한 승격) |
| 409 | 상태·version·멱등 충돌 | 상태 전이 불가, `version` 불일치, 멱등키 재사용, 행 잠금 경쟁 패배 |
| 422 | 도메인 검증 실패 | 값·범위·조합 위반, 제공자의 명확한 거절(한도 초과 등) |
| 429 | 제한 초과 | 인증 시도·알림 발송 등 호출 제한 |
| 503 | 제공자 실패·미확정 | 제공자 연결 실패(`PROVIDER_UNAVAILABLE`), 결과 판별 불가(`PROVIDER_RESULT_UNKNOWN`) |
| 500 | 서버 오류 | 그 외 서버 실패 |

**규율 네 줄.** 없는 리소스와 없는 기능은 404다. 타인 소유 리소스에 대한 행위와 역할 불일치는 403이다. 상태·version·멱등 충돌은 409다. 값·도메인 위반은 422다. 이 네 줄로 판단이 갈리지 않는 오류는 이 명세에 존재하지 않는다.

에이전트 관련 두 코드는 다음과 같이 고정한다.

- `PAYMENT_PENDING` 또는 종결 상태의 에이전트를 수정·연장·취소하려 하면 `409 AGENT_NOT_MUTABLE`(AP-REG-005).
- 재생성이 허용되지 않는 상태(`ACTIVE`, `PAYMENT_PENDING`, `DONE`)를 원본으로 재생성하려 하면 `409 AGENT_NOT_RECREATABLE`(AP-REG-007).

### 1.12 공통 오류코드

| HTTP | `code` | 조건 |
|---|---|---|
| 400 | `MALFORMED_REQUEST` | 본문·파라미터 형식 오류 |
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | 필수 `Idempotency-Key` 누락 |
| 400 | `VERSION_REQUIRED` | 필수 `version` 누락 |
| 401 | `UNAUTHENTICATED` | 인증 실패 |
| 403 | `FORBIDDEN` | 역할 불일치 또는 소유 조건 불일치 |
| 409 | `VERSION_CONFLICT` | `version` 불일치 |
| 409 | `IDEMPOTENCY_KEY_REUSED` | 같은 키·다른 지문 |
| 409 | `IDEMPOTENCY_REQUEST_IN_PROGRESS` | 같은 키의 요청이 처리 중 |
| 422 | `VALIDATION_FAILED` | 값 검증 실패(`fieldErrors` 채움) |
| 429 | `RATE_LIMITED` | 호출 제한 초과 |
| 503 | `PROVIDER_UNAVAILABLE` | 제공자 연결·응답 실패이며 원 요청 미도달이 확인됨 |
| 503 | `PROVIDER_RESULT_UNKNOWN` | 결과 판별 불가. 마커가 남아 있고 이후 복구는 조회 전용 |
| 500 | `INTERNAL_ERROR` | 그 외 |

### 1.13 상태 노출 매핑

내부 상태를 사용자·관리자에게 어떤 이름으로, 어떤 필드와 함께, 어떤 다음 행동과 함께 보여주는지 고정한다. "허용 다음 행동"에 없는 조작은 이 API에 존재하지 않는다.

| 리소스 | 내부 상태 | 노출 상태 | 노출 필드 | 허용 다음 행동 | 행동 주체 |
|---|---|---|---|---|---|
| `payment_method` | `ACTIVE` (`revocation_requested_at` NULL) | `ACTIVE` / `revocation: NONE` | §2.1 정본 표현(`id`, `issuerCode`, `maskedNumber`, `alias`, `status`, `version`, `revocation`) | 카드 교체(PATCH), 해지(DELETE), 에이전트에서 선택 | 소유 구매자 |
| `payment_method` | `ACTIVE` (`revocation_requested_at` non-null) | `ACTIVE` / `revocation: DEFERRED` | 위와 동일 | 없음(해지 마무리 대기). 새 에이전트 선택 불가 | 내부 |
| `payment_method` | `REVOKED` | `REVOKED` / `revocation: COMPLETED` | 위와 동일 | 없음(재등록은 새 행) | — |
| `linked_account` | `verified_at` NULL | `verified: false` | `id`, `bankCode`, `maskedAccountNo`, `holderName`, `verified` | 1원 인증코드 제출 | 소유자 |
| `linked_account` | `verified_at` non-null | `verified: true` | 위 + `verifiedAt` | 없음(정산·환불 수취 계좌로 사용) | 내부 |
| `agent` | `ACTIVE` | `ACTIVE` | 조건 전체, `status`, `version`, `createdAt`, `expiresAt` | 수정, 연장, 취소 | 소유 구매자 |
| `agent` | `PAYMENT_PENDING` | `PAYMENT_PENDING` | 위 + `payment.state` | 조회만 | — |
| `agent` | `DONE` | `DONE` | 위 + `orderId` | 주문 상세 조회 | 소유 구매자 |
| `agent` | `PAYMENT_FAILED` | `PAYMENT_FAILED` | 위 + `payment.state = FAILED` | 재생성 | 소유 구매자 |
| `agent` | `PAYMENT_METHOD_INVALID` | `PAYMENT_METHOD_INVALID` | 위 | 다른 카드로 재생성 | 소유 구매자 |
| `agent` | `CANCELLED` | `CANCELLED` | 위 | 재생성 | 소유 구매자 |
| `agent` | `EXPIRED` | `EXPIRED` | 위 | 재생성 | 소유 구매자 |
| `listing` | `AVAILABLE` | `AVAILABLE` | 매물 공개 필드, `version` | 구매, 가격제안 | 구매자 |
| `listing` | `RESERVED` | `RESERVED` | 위 | 예약 구매자만 제안가 결제 | 예약 구매자 |
| `listing` | `PAYMENT_PENDING` | `PAYMENT_PENDING` | 위 | 없음 | — |
| `listing` | `SUSPENDED_BY_POLICY` | `SUSPENDED_BY_POLICY` | 위 | 임시 정지 종료 후 판매자 수동 재활성화(범위 밖 엔드포인트) | 판매자 |
| `listing` | `SOLD` | `SOLD` | 위 | 없음 | — |
| `payment` | `REQUESTED` | `AWAITING_RESULT` | `id`, 금액 4종, `listingId`, `agentId`, `orderId`, `createdAt` | 없음(결과 대기) | — |
| `payment` | `UNKNOWN` | `AWAITING_RESULT` | 위 | 없음(내부 대사 진행) | 내부 |
| `payment` | `REVIEW_REQUIRED` | `UNDER_REVIEW` | 위 | 관리자 대사 | `ADMIN` |
| `payment` | `SUCCEEDED` | `PAID` | 위 + `orderId` | 주문 흐름으로 이동 | 구매자 |
| `payment` | `FAILED` | `FAILED` | 위 | 에이전트 재생성 또는 재구매 | 구매자 |
| `payment` | `CANCELLED` | `OFFSET_BY_REFUND` | 위 + `refund.state` | 없음 | — |
| `` `order` `` | `PAID` | `PAID` | 주문 필드 전체, `version`, `autoConfirmAt` | 발송 표시(판매자), 구매확정·분쟁(구매자), 취소(판매자) | 판매자·구매자 |
| `` `order` `` | `TICKET_SENT` | `TICKET_SENT` | 위 | 구매확정·분쟁(구매자) | 구매자 |
| `` `order` `` | `CONFIRMED` | `CONFIRMED` | 위 + `settlement.state` | 없음(종결) | — |
| `` `order` `` | `DISPUTED` | `DISPUTED` | 위 + `dispute` 요약 | 관리자 판정 | `ADMIN` |
| `` `order` `` | `REFUND_PENDING` | `REFUND_PENDING` | 위 + `refund.state` | 없음(이체 결과 대기) | 내부 |
| `` `order` `` | `CANCELLED` | `CANCELLED` | 위 + `refund.state` | 없음(종결) | — |
| `` `order` `` | `REFUNDED` | `REFUNDED` | 위 + `refund.state` | 없음(종결) | — |
| `settlement` | `REQUESTED` | `REQUESTED` | `id`, `amount`, `state`, `createdAt` | 계좌 연결·인증(판매자) | 판매자 |
| `settlement` | `UNKNOWN` | `AWAITING_RESULT` | 위 | 없음(내부 대사) | 내부 |
| `settlement` | `SUCCEEDED` | `SUCCEEDED` | 위 + `completedAt` | 없음 | — |
| `settlement` | `FAILED` | `FAILED` | 위 | 계좌 수정 후 재시도(내부 새 작업). 플랫폼측 실패는 복구 서비스가 자동 재시도 | 판매자 또는 정산·환불 복구 서비스 |
| `settlement` | `REVIEW_REQUIRED` | `UNDER_REVIEW` | 위 + `operationRef`(ADMIN) | 관리자 대사 | `ADMIN` |
| `refund` | `REQUESTED` | `REQUESTED` | `id`, `amount`, `state`, `cause`, `awaitingBuyerAccount` | 계좌 연결·인증(구매자) | 구매자 |
| `refund` | `UNKNOWN` | `AWAITING_RESULT` | 위 | 없음(내부 대사) | 내부 |
| `refund` | `SUCCEEDED` | `SUCCEEDED` | 위 + `completedAt` | 없음 | — |
| `refund` | `FAILED` | `FAILED` | 위 | 계좌 수정 후 재시도(내부 새 작업). 플랫폼측 실패는 복구 서비스가 자동 재시도 | 구매자 또는 정산·환불 복구 서비스 |
| `refund` | `REVIEW_REQUIRED` | `UNDER_REVIEW` | 위 + `operationRef`(ADMIN) | 관리자 대사 | `ADMIN` |
| `financial_operation` | `PREPARED`·`STARTED`·`UNKNOWN` | 노출하지 않음 | — | 내부 복구 | 내부 |
| `financial_operation` | `REVIEW_REQUIRED` | `UNDER_REVIEW`(ADMIN) | `operationRef`, `ownerType`, `operationType`, `status`, `createdAt`, `updatedAt` | 관리자 대사 | `ADMIN` |
| `financial_operation` | `SUCCEEDED`·`FAILED` | `SUCCEEDED`·`FAILED`(ADMIN) | 위 | 없음 | — |
| `user.seller_status` | `ACTIVE` | `ACTIVE` | `sellerStatus` | 매물 등록·활성화 가능 | 판매자 |
| `user.seller_status` | `TEMPORARILY_SUSPENDED` | `TEMPORARILY_SUSPENDED` | `sellerStatus`, `sellSuspendedUntil`(본인) | 구매·이행·채팅·분쟁 대응만 | 판매자 |
| `user.seller_status` | `PERMANENTLY_SUSPENDED` | `PERMANENTLY_SUSPENDED` | `sellerStatus` | 판매 불가(종결) | — |

`payment`·`settlement`·`refund`의 `UNKNOWN`은 사용자에게 `AWAITING_RESULT`으로만 보인다. 내부 대사 단계를 사용자 화면 상태로 만들지 않기 위한 규칙이며, 카드 승인 불명확 시 `listing`과 `agent`가 `PAYMENT_PENDING`에 남는 동결 규칙과 일관된다.

---

## 2. 결제수단·연결계좌 API

이 절의 모든 제공자 변경 엔드포인트는 §1.7의 마커 순서를 따르고 `Idempotency-Key`를 요구한다. 제공자 요청·응답 필드는 검증된 계약(`docs/integrations/ssafy-card-payment-contract.md`, VERDICT PASS)에 문서화된 것만 사용하며, 그 값은 사용자 응답에 나가지 않는다.

**공통 소유 조건**: `payment_method.user_id = :authUserId`, `linked_account.user_id = :authUserId`. 불일치는 403 `FORBIDDEN`이고, 어느 사용자에게도 없는 식별자는 404다.

### 2.1 정본 결제수단 표현

등록·목록·수정·해지 응답과 §1.13의 노출 필드는 **아래 일곱 필드로 고정한다.** 다른 필드를 더하지 않는다.

```json
{
  "id": 7,
  "issuerCode": "SHINHAN",
  "maskedNumber": "100576******8098",
  "alias": "신한 자동결제",
  "status": "ACTIVE",
  "version": 0,
  "revocation": "NONE"
}
```

| 필드 | 설명 |
|---|---|
| `id`·`issuerCode`·`maskedNumber`·`alias`·`status` | 브리프가 고정한 다섯 개의 노출 필드. `maskedNumber`는 제공자 응답 `REC.cardNo`의 마스킹 값 |
| `version` | 동시성 토큰. `PATCH`·`DELETE`가 요구하므로 클라이언트가 읽을 수 있어야 한다 |
| `revocation` | `revocation_requested_at`에서 파생한 `NONE`·`DEFERRED`·`COMPLETED`. 원 시각은 노출하지 않는다 |

**에이전트가 이 결제수단을 선택할 수 있는 조건은 `status = ACTIVE AND revocation = NONE`이다.** 이 노출 조건은 내부 불변식 `status = 'ACTIVE' AND subscription_id IS NOT NULL AND revocation_requested_at IS NULL`과 정확히 대응한다(`subscription_id IS NOT NULL`이 등록 확정 전 창구간을, `revocation_requested_at IS NULL`이 `revocation = DEFERRED`를 배제한다. ERD §3.5·§4.5·§5.2·§5.7). 별도 파생 플래그를 두지 않는다. `subscriptionId`·`subscriptionServiceId`·`subscriptionServiceName`·`revocationRequestedAt`과 제공자 원문은 어떤 응답에도 없다.

해지 응답만 이 표현에 `terminatedAgentIds`·`deferredAgentIds` 두 필드를 더한다(그 호출의 결과 보고이며 리소스 표현의 일부가 아니다).

### POST /api/payment-methods/automatic

자동결제 카드를 금융망 정기결제로 등록한다.

- **액터**: `USER`(구매자)
- **소유 조건**: 생성 결과는 인증 사용자 소유로 고정한다. 다른 사용자를 지정하는 파라미터는 없다.
- **헤더**: `Authorization` 필수, `Idempotency-Key` 필수(스코프 `CREATE:/api/payment-methods/automatic`)
- **`version`**: 없음(새 행은 `version = 0`)

요청

```json
{
  "cardNo": "1005760000008098",
  "issuerCode": "SHINHAN",
  "alias": "신한 자동결제"
}
```

| 필드 | 필수 | 검증 |
|---|---|---|
| `cardNo` | Y | 숫자 16자리. **저장하지 않고 응답·알림·로그에도 남기지 않는다.** 위반 시 422 `CARD_NUMBER_INVALID` |
| `issuerCode` | Y | 1–20자. 사용자가 선택한 카드사 코드 |
| `alias` | Y | 1–30자. 사용자 지정 별칭 |

응답 `201 Created`

```json
{
  "id": 7,
  "issuerCode": "SHINHAN",
  "maskedNumber": "100576******8098",
  "alias": "신한 자동결제",
  "status": "ACTIVE",
  "version": 0,
  "revocation": "NONE"
}
```

§2.1의 정본 표현 그대로다.

부수 효과와 순서

등록 하나는 **`SUBSCRIPTION_REGISTER` operation 아래의 두 제공자 호출**(서비스 생성 + 구독 등록)로 이루어진 복합 작업이다.

1. `payment_method` 행을 `status = 'ACTIVE'`, `subscription_id = NULL`, `subscription_service_id = NULL`로 커밋한다. 결제수단마다 고유한 `subscription_service_name`을 이때 배정한다(등록 응답 유실 복구의 상관 키).
2. `financial_operation(owner_type = PAYMENT_METHOD, operation_type = SUBSCRIPTION_REGISTER, parent_operation_id = NULL)`을 `PREPARED`로 커밋한다.
3. **1단계 호출 — 서비스 생성.** 이 마커를 부모로 하는 자식 작업(`parent = SUBSCRIPTION_REGISTER`, **자기 기관거래고유번호**)을 `PREPARED → STARTED`로 커밋한 직후 `createSubscriptionService`를 한 번 호출한다. 요청 파라미터는 고정이다 — `serviceName = subscription_service_name`, `monthlyPrice = 1`(KRW 센티널), `billingCycle`은 후속 등록에서 `MONTHLY`, `endDate` 미지정. 응답 `REC.serviceId`를 `payment_method.subscription_service_id`에 기록한다(내부 값, 어떤 응답에도 노출하지 않는다). SEQ-04의 사전 건수 조회 자식과 같은 패턴이다.
   - **이 호출의 응답이 유실되면 다시 호출하지 않는다.** 원 서비스 생성 작업을 `parent_operation_id`로 참조하는 새 `PREPARED` `HISTORY_LOOKUP` 자식 작업을 만들고 `inquireSubscriptionService`를 호출해 고유 `serviceName`을 찾는다. 목록에 있으면 원 요청 도달 + `serviceId` 확보이고, 없으면 미도달이므로 새 `PREPARED` 작업으로 1단계를 처음부터 수행한다. 조회 하나가 도달 여부와 식별자를 동시에 확정하므로 재호출이 필요 없다. (`E4102`는 제공자의 중복 방지 장치일 뿐 복구 단계가 아니다. §1.7의 효과 멱등 재호출은 여전히 해지·카드 교체 두 가지뿐이다.)
4. **2단계 호출 — 구독 등록.** 원 `SUBSCRIPTION_REGISTER` 작업을 `STARTED`로 커밋한 직후 `subscriptionPayment(serviceId = subscription_service_id, cardNo, billingCycle = MONTHLY, startDate = 오늘, endDate 미지정)`을 한 번 호출한다.
5. 성공하면 같은 트랜잭션에서 `subscription_id`와 `masked_number`를 기록하고 작업을 `SUCCEEDED`로 만든다. **이 시점부터 에이전트가 이 결제수단을 선택할 수 있다**(`status = 'ACTIVE' AND subscription_id IS NOT NULL AND revocation_requested_at IS NULL`).
6. 명확한 실패(`E4030`·`E4031`·`E4032`·`E4036`)는 작업을 `FAILED`로, `payment_method`를 `REVOKED`로 남겨 감사 흔적을 유지한다. 요구사항 §3에 없는 중간 상태를 만들지 않기 위한 처리다.
7. 등록 확정 시 웹 알림을 트랜잭션 안에 저장하고 커밋 이후 SMS를 발송한다(AP-NOTIFY-001).

`monthlyPrice = 1`을 쓰는 이유: 실제 청구 금액은 언제나 `paySubscriptionNow.amount`로 요청별 지정하므로 서비스의 월 금액은 대사에 쓰이지 않는다. 1원으로 고정해 두면 **제공자가 자체 일정으로 일으키는 월 정기 청구가 금액 1원으로 식별되어 대사 축에서 기계적으로 제외**된다(§4.3). 월 1원의 잔여 청구는 수용된 샌드박스 한계다.

유실 응답 복구(mutation 재전송 없음)

- **`subscriptionPayment`는 어떤 경우에도 다시 호출하지 않는다.** 원 작업을 `parent_operation_id`로 참조하는 새 `PREPARED` `HISTORY_LOOKUP` 자식 작업을 만들고 `inquireSubscriptionList`를 호출해 고유 `subscription_service_name`(= `subscriptionName`)으로 `subscriptionId`를 찾는다. 이것이 유일한 복구 수단이다.
- 판별 불가면 작업을 `UNKNOWN`으로 남기고 `503 PROVIDER_RESULT_UNKNOWN`을 반환한다. 응답을 저장하지 않으므로 같은 키의 재요청은 핸들러를 다시 타지만 마커를 발견해 **조회 전용 경로만** 수행한다.

**같은 카드의 중복 등록은 허용되며 무해하다.** 결제수단마다 새 `serviceName`으로 서비스를 만들므로 같은 카드를 두 번 등록하면 서로 다른 서비스 두 개와 구독 두 개가 생길 뿐이고, 각 결제수단은 독립적으로 승인·해지된다. GETIT은 카드번호를 저장하지 않으므로 **같은 카드인지 알 수 없고 알 필요도 없다.** 따라서 "이미 등록된 카드"를 뜻하는 오류는 이 엔드포인트에 존재하지 않는다.

오류

| HTTP | `code` | 조건 |
|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | 멱등키 누락 |
| 409 | `IDEMPOTENCY_KEY_REUSED` | 같은 키·다른 지문 |
| 422 | `CARD_NUMBER_INVALID` | `cardNo` 형식 위반 |
| 422 | `CARD_NOT_REGISTRABLE` | 제공자의 명확한 거절(카드 없음·소유자 불일치·비정상·만료). 사용자 메시지는 "카드 정보를 확인해 주세요"이며 제공자 코드는 노출하지 않는다 |
| 422 | `VALIDATION_FAILED` | `issuerCode`·`alias` 위반 |
| 503 | `PROVIDER_UNAVAILABLE` | 원 요청 미도달이 확인된 연결 실패 |
| 503 | `PROVIDER_RESULT_UNKNOWN` | 결과 판별 불가. 마커 유지, 재승인·재등록 없음 |

- **요구사항**: AP-REG-008, AP-NOTIFY-001, AP-NOTIFY-003

### GET /api/payment-methods

본인 결제수단 목록을 조회한다.

- **액터**: `USER`
- **소유 조건**: `payment_method.user_id = :authUserId`인 행만 반환한다.
- **헤더**: `Authorization` 필수
- **쿼리**: `status`(`ACTIVE`·`REVOKED`, 생략 시 전체), `cursor`, `limit`(기본 20, 최대 100)
- **정렬**: `created_at DESC, id DESC`

응답 `200 OK`

```json
{
  "items": [
    {
      "id": 7,
      "issuerCode": "SHINHAN",
      "maskedNumber": "100576******8098",
      "alias": "신한 자동결제",
      "status": "ACTIVE",
      "version": 0,
      "revocation": "NONE"
    },
    {
      "id": 4,
      "issuerCode": "KB",
      "maskedNumber": "552003******1177",
      "alias": "국민 예비",
      "status": "ACTIVE",
      "version": 2,
      "revocation": "DEFERRED"
    }
  ],
  "nextCursor": null,
  "hasNext": false
}
```

- 항목은 §2.1의 정본 표현이다. 두 번째 항목은 `revocation = DEFERRED`이므로 새 에이전트가 선택할 수 없다.
- 조회 전용이므로 제공자 호출과 `financial_operation`이 없다.

오류: 401 `UNAUTHENTICATED`, 400 `MALFORMED_REQUEST`(커서 해석 실패), 422 `VALIDATION_FAILED`(`limit > 100`).

- **요구사항**: AP-REG-001(등록 시 선택 가능 카드 확인), AP-REG-008

### PATCH /api/payment-methods/{paymentMethodId}

별칭을 수정하거나, 재발급된 카드로 같은 정기결제 구독의 카드를 교체한다.

- **액터**: `USER`
- **소유 조건**: `payment_method.id = :paymentMethodId AND user_id = :authUserId`
- **헤더**: `Authorization` 필수. `cardNo`가 포함된 요청(제공자 변경)은 `Idempotency-Key` 필수(스코프 `PAYMENT_METHOD:7`)
- **`version`**: 필수

요청(별칭만 — 제공자 호출 없음)

```json
{ "version": 0, "alias": "신한 자동구매용" }
```

요청(카드 교체 — 제공자 `updateSubscription` 호출)

```json
{ "version": 0, "cardNo": "1005760000009911" }
```

| 필드 | 필수 | 검증 |
|---|---|---|
| `version` | Y | 불일치 시 409 `VERSION_CONFLICT` |
| `alias` | N | 1–30자 |
| `cardNo` | N | 숫자 16자리. 저장하지 않는다. 포함되면 제공자 변경 호출이 발생한다 |

`alias`와 `cardNo` 둘 다 없으면 422 `VALIDATION_FAILED`다.

응답 `200 OK`

```json
{
  "id": 7,
  "issuerCode": "SHINHAN",
  "maskedNumber": "100576******9911",
  "alias": "신한 자동구매용",
  "status": "ACTIVE",
  "version": 1,
  "revocation": "NONE"
}
```

§2.1의 정본 표현 그대로다.

상태·version 선행조건

- `status = 'ACTIVE'`여야 한다. `REVOKED`는 나가는 전이가 없으므로 409 `PAYMENT_METHOD_REVOKED`다.
- `revocation = 'DEFERRED'`(해지 지연 중)면 409 `PAYMENT_METHOD_REVOCATION_PENDING`이다.
- 카드 교체는 이 결제수단에 `REQUESTED`·`UNKNOWN` 결제가 없어야 한다. 있으면 409 `PAYMENT_IN_PROGRESS`다. (구독, 결제일, 금액) 대사 축의 직렬화 불변식을 카드 교체가 깨뜨리지 못하게 하는 규칙이다(AP-PAY-002).

부수 효과

- 별칭만 바꾸는 요청은 로컬 갱신 하나이며 `version`이 1 증가한다. 제공자 호출과 `financial_operation`이 없다.
- 카드 교체는 `financial_operation(PAYMENT_METHOD, SUBSCRIPTION_UPDATE, parent = NULL)`을 `PREPARED → STARTED`로 커밋한 뒤 `updateSubscription`을 한 번 호출한다. 성공 시 `masked_number`를 갱신하고 `version`을 1 증가시킨다. `subscription_id`는 바뀌지 않으므로 이 결제수단을 참조하는 에이전트는 영향을 받지 않는다.
유실 응답 복구(mutation 반복 아님)

- **`inquireSubscriptionList`는 카드번호를 반환하지 않으므로 마스킹 번호 비교로는 도달 여부를 판별할 수 없다.** 따라서 카드 교체의 복구는 조회가 아니라 **효과 멱등 재호출**이다. 원 작업을 `parent_operation_id`로 참조하는 새 `PREPARED` `SUBSCRIPTION_UPDATE` 자식 작업을 만들고, 새 기관거래고유번호로 **같은 `subscriptionId` + 같은 `cardNo`** 를 재전송한다.
- 같은 카드로의 교체는 제공자 의미상 무연산(no-op)이므로 이 재호출은 새로운 변경을 만들지 않는다. 원 요청이 도달했든 아니든 최종 상태는 "그 카드로 교체됨" 하나뿐이다. 구독이 이미 해지된 경우에는 `E4037`이 그 사실을 알려 준다.
- **재호출은 최대 1회다.** 그래도 판별할 수 없으면 작업을 `UNKNOWN` → `REVIEW_REQUIRED`로 두고 503 `PROVIDER_RESULT_UNKNOWN`을 반환한다. 세 번째 호출은 없다.

오류

| HTTP | `code` | 조건 |
|---|---|---|
| 403 | `FORBIDDEN` | 타인 소유 결제수단 |
| 404 | `PAYMENT_METHOD_NOT_FOUND` | 어느 사용자에게도 없는 결제수단 |
| 409 | `VERSION_CONFLICT` | `version` 불일치 |
| 409 | `PAYMENT_METHOD_REVOKED` | 이미 해지됨 |
| 409 | `PAYMENT_METHOD_REVOCATION_PENDING` | 해지 지연 중 |
| 409 | `PAYMENT_IN_PROGRESS` | 같은 결제수단에 `REQUESTED`/`UNKNOWN` 결제 존재 |
| 409 | `IDEMPOTENCY_KEY_REUSED` | 같은 키·다른 지문 |
| 422 | `CARD_NUMBER_INVALID` / `VALIDATION_FAILED` | 값 검증 실패 |
| 422 | `CARD_NOT_REGISTRABLE` | 제공자의 명확한 거절 |
| 503 | `PROVIDER_UNAVAILABLE` / `PROVIDER_RESULT_UNKNOWN` | 제공자 실패·미확정 |

- **요구사항**: AP-REG-008, AP-PAY-002(직렬화 불변식 보호)

### DELETE /api/payment-methods/{paymentMethodId}

자동결제 카드를 해지한다. 연결된 `ACTIVE` 에이전트는 즉시 종료하고, `PAYMENT_PENDING` 에이전트가 있으면 해지를 지연한다.

- **액터**: `USER`
- **소유 조건**: `payment_method.id = :paymentMethodId AND user_id = :authUserId`
- **헤더**: `Authorization` 필수, `Idempotency-Key` 필수(스코프 `PAYMENT_METHOD:7`)
- **쿼리**: `version` 필수(본문이 없는 메서드이므로 `?version=0`으로 보낸다)

요청 본문 없음. 예: `DELETE /api/payment-methods/7?version=0`

응답 `200 OK` — 즉시 해지된 경우

```json
{
  "id": 7,
  "issuerCode": "SHINHAN",
  "maskedNumber": "100576******8098",
  "alias": "신한 자동결제",
  "status": "REVOKED",
  "version": 1,
  "revocation": "COMPLETED",
  "terminatedAgentIds": [4821, 4830],
  "deferredAgentIds": []
}
```

응답 `200 OK` — `PAYMENT_PENDING` 에이전트 때문에 지연된 경우

```json
{
  "id": 7,
  "issuerCode": "SHINHAN",
  "maskedNumber": "100576******8098",
  "alias": "신한 자동결제",
  "status": "ACTIVE",
  "version": 1,
  "revocation": "DEFERRED",
  "terminatedAgentIds": [4821],
  "deferredAgentIds": [4835]
}
```

상태 선행조건

- `status = 'ACTIVE'`여야 한다. 이미 `REVOKED`면 409 `PAYMENT_METHOD_REVOKED`다.
- `version` 불일치는 409 `VERSION_CONFLICT`다.
- `revocation = 'DEFERRED'` 상태에서의 재요청은 같은 키·같은 지문이면 원 응답 재생, 다른 키면 409 `PAYMENT_METHOD_REVOCATION_PENDING`이다.

부수 효과와 순서

1. 트랜잭션 1: `payment_method` 행을 잠그고 `ix_agent_payment_method`로 참조 에이전트를 찾는다.
   - `ACTIVE` 에이전트는 **즉시** `PAYMENT_METHOD_INVALID`로 종료하고 각각 `version`을 1 증가시킨다(AP-REG-008).
   - `PAYMENT_PENDING` 에이전트가 하나라도 있으면 `revocation_requested_at = now`를 기록하고 `payment_method.status`는 `ACTIVE`로 유지한 채 `version`을 1 증가시킨다. **이 시점부터 `revocation = DEFERRED`이므로 새 에이전트가 이 결제수단을 선택할 수 없다.** 제공자 해지 호출은 하지 않는다.
2. 지연이 아닌 경우: `financial_operation(PAYMENT_METHOD, SUBSCRIPTION_CANCEL, parent = NULL)`을 `PREPARED → STARTED`로 커밋한 뒤 `cancelSubscription(subscriptionId)`을 한 번 호출하고, 성공 또는 `E4037`(이미 해지) 확인 시 `payment_method`를 `REVOKED`로 확정한다.
3. 지연된 경우의 마무리는 **내부 트리거**다(§6.2). `PAYMENT_PENDING` 결제가 `SUCCEEDED`/`FAILED`로 확정되어 에이전트가 `DONE` 또는 `PAYMENT_FAILED`로 종결한 직후, `ix_payment_method_revocation`으로 찾은 행에 대해 2번 절차를 수행한다. `revocation_requested_at`이 영속되므로 서버 재시작 후에도 이어진다.
   - **승인 후 확정 불가로 보상 환불이 끝난 건도 이 조건을 만족시킨다.** 보상 환불이 `SUCCEEDED`가 되는 상쇄 트랜잭션이 에이전트를 `PAYMENT_PENDING → PAYMENT_FAILED`로 종결하므로(ERD §5.2 `보상 환불 복구 서비스` 행), 그 에이전트 때문에 지연되어 있던 해지도 같은 트리거로 마무리된다. 이 전이가 없으면 지연 해지는 영구히 완료되지 않는다.
4. 해지 확정 시 웹 알림을 저장하고 커밋 이후 SMS를 발송한다. 종료된 에이전트는 알림 본문에 개수로만 표기하고 제공자 식별자를 넣지 않는다.

유실 응답 복구(mutation 재전송 없음)

- 원 작업을 `parent_operation_id`로 참조하는 **새 `PREPARED` `SUBSCRIPTION_CANCEL`** 작업을 만들고 새 기관거래고유번호로 같은 `subscriptionId`에 재호출한다. `E4037`(이미 해지)은 원 요청 도달을 확인해 주므로 이 재호출은 해지 효과를 중복 적용하지 않으며, 따라서 mutation의 반복이 아니다.
- 그래도 판별 불가면 작업을 `UNKNOWN`으로 남기고 503 `PROVIDER_RESULT_UNKNOWN`을 반환한다. 결제수단은 `ACTIVE`로 남고 복구 서비스가 이어받는다.

오류

| HTTP | `code` | 조건 |
|---|---|---|
| 400 | `VERSION_REQUIRED` | `version` 쿼리 누락 |
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | 멱등키 누락 |
| 403 | `FORBIDDEN` | 타인 소유 결제수단 |
| 404 | `PAYMENT_METHOD_NOT_FOUND` | 어느 사용자에게도 없는 결제수단 |
| 409 | `VERSION_CONFLICT` | `version` 불일치 |
| 409 | `PAYMENT_METHOD_REVOKED` | 이미 해지됨 |
| 409 | `PAYMENT_METHOD_REVOCATION_PENDING` | 다른 키로 지연 해지 재요청 |
| 409 | `IDEMPOTENCY_KEY_REUSED` | 같은 키·다른 지문 |
| 503 | `PROVIDER_UNAVAILABLE` / `PROVIDER_RESULT_UNKNOWN` | 제공자 실패·미확정 |

- **요구사항**: AP-REG-008, AP-REG-005(진행 중 결제 보호), AP-NOTIFY-001

### POST /api/linked-accounts

입금 계좌를 연결하고 1원 인증을 시작한다. **판매자 정산 수취 계좌와 구매자 환불 수취 계좌가 같은 엔드포인트를 쓴다.**

- **액터**: `USER`(판매자·구매자 공용)
- **소유 조건**: 생성 결과는 인증 사용자 소유로 고정한다.
- **헤더**: `Authorization` 필수, `Idempotency-Key` 필수(스코프 `CREATE:/api/linked-accounts`)
- **`version`**: 없음(`linked_account`는 `version`을 두지 않는다 — 인증 후 값이 바뀌지 않고 연결·해지만 있다)

요청

```json
{
  "bankCode": "001",
  "accountNo": "0016174648358792",
  "holderName": "김구매"
}
```

| 필드 | 필수 | 검증 |
|---|---|---|
| `bankCode` | Y | 3자 숫자 |
| `accountNo` | Y | 최대 16자 숫자. 같은 사용자·같은 계좌 중복 연결은 409(`ux_linked_account_user_no`) |
| `holderName` | Y | 1–60자 |

응답 `201 Created`

```json
{
  "id": 12,
  "bankCode": "001",
  "maskedAccountNo": "001617******8792",
  "holderName": "김구매",
  "verified": false,
  "verifiedAt": null,
  "purpose": ["SETTLEMENT", "REFUND"]
}
```

노출은 마스킹 계좌 정보와 인증 상태뿐이다. **인증코드(`authCode`), 서비스 인증 문구(`authText`), 기관 인증정보, 제공자 원문 payload는 응답·알림·로그에 넣지 않는다.**

부수 효과와 순서

1. `linked_account` 행을 `verified_at = NULL`로 커밋한다. 이 상태에서는 정산·환불 이체 대상이 아니다.
2. `financial_operation(owner_type = LINKED_ACCOUNT, operation_type = ACCOUNT_AUTH_OPEN, parent = NULL)`을 `PREPARED → STARTED`로 커밋한 뒤 `openAccountAuth(accountNo, authText)`를 한 번 호출한다.
3. 사용자는 계좌 거래내역에 표시된 인증코드를 확인해 `POST /api/linked-accounts/{linkedAccountId}/verify`로 제출한다.
4. 유실 응답 복구: 원 작업을 부모로 하는 새 `PREPARED` `ACCOUNT_AUTH_CHECK` 자식 작업으로 판별한다. `A1086`(발급 기록 없음)은 원 요청 미도달, `A1087`(만료)·`A1088`(코드 불일치)은 도달을 뜻한다. 송금을 반복하지 않고 판별할 수 있다. 판별 불가면 `UNKNOWN`으로 남기고 503 `PROVIDER_RESULT_UNKNOWN`을 반환한다.

오류

| HTTP | `code` | 조건 |
|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | 멱등키 누락 |
| 409 | `LINKED_ACCOUNT_DUPLICATE` | 같은 사용자·같은 계좌번호가 이미 존재 |
| 409 | `IDEMPOTENCY_KEY_REUSED` | 같은 키·다른 지문 |
| 422 | `ACCOUNT_NUMBER_INVALID` / `VALIDATION_FAILED` | 값 검증 실패 |
| 422 | `ACCOUNT_NOT_VERIFIABLE` | 제공자의 명확한 거절(존재하지 않는 계좌 등) |
| 429 | `RATE_LIMITED` | 1원 인증 시도 제한 초과 |
| 503 | `PROVIDER_UNAVAILABLE` / `PROVIDER_RESULT_UNKNOWN` | 제공자 실패·미확정 |

- **요구사항**: AP-REG-008(계좌 인증 마커), AP-ORDER-004(정산 수취 계좌), AP-ORDER-007(환불 수취 계좌), AP-PAY-008(보상 환불 수취 계좌)

### POST /api/linked-accounts/{linkedAccountId}/verify

1원 인증코드를 검증해 계좌를 인증 완료 상태로 만든다.

- **액터**: `USER`
- **소유 조건**: `linked_account.id = :linkedAccountId AND user_id = :authUserId`
- **헤더**: `Authorization` 필수, `Idempotency-Key` 필수(스코프 `LINKED_ACCOUNT:12`)
- **`version`**: 없음

요청

```json
{ "authCode": "7412" }
```

`authCode`는 4자 숫자이며 **저장하지 않는다.** 검증 후 즉시 폐기한다.

응답 `200 OK`

```json
{
  "id": 12,
  "bankCode": "001",
  "maskedAccountNo": "001617******8792",
  "holderName": "김구매",
  "verified": true,
  "verifiedAt": "2026-08-26T18:03:11+09:00",
  "purpose": ["SETTLEMENT", "REFUND"]
}
```

상태 선행조건

- `verified_at IS NULL`이어야 한다. 이미 인증된 계좌는 409 `LINKED_ACCOUNT_ALREADY_VERIFIED`다.
- 인증 개시 작업(`ACCOUNT_AUTH_OPEN`)이 존재해야 한다. 없으면 409 `ACCOUNT_AUTH_NOT_ISSUED`다.

부수 효과와 순서

1. `financial_operation(LINKED_ACCOUNT, ACCOUNT_AUTH_CHECK, parent = 원 ACCOUNT_AUTH_OPEN 작업)`을 `PREPARED → STARTED`로 커밋한 뒤 `checkAuthCode(accountNo, authText, authCode)`를 호출한다.
2. 성공하면 `verified_at = now`를 커밋한다. 이 계좌는 그 순간부터 정산·환불 이체 대상이다.
3. 커밋 이후(**내부 트리거**, §6.2) 이 사용자에게 `linked_account_id IS NULL`로 보류된 `refund(REQUESTED)`와 `settlement(REQUESTED)`가 있으면 계좌를 바인딩하고 §1.7의 마커 절차로 이체를 실행한다. 즉 **환불 보류의 해소 경로가 이 엔드포인트**다(AP-ORDER-007).
4. 알림은 웹 알림 저장 후 커밋 이후 SMS 발송이다.

오류

| HTTP | `code` | 조건 |
|---|---|---|
| 403 | `FORBIDDEN` | 타인 소유 연결계좌 |
| 404 | `LINKED_ACCOUNT_NOT_FOUND` | 어느 사용자에게도 없는 연결계좌 |
| 409 | `LINKED_ACCOUNT_ALREADY_VERIFIED` | 이미 인증됨 |
| 409 | `ACCOUNT_AUTH_NOT_ISSUED` | 인증 개시 기록 없음(`A1086`) |
| 409 | `ACCOUNT_AUTH_EXPIRED` | 인증코드 만료(`A1087`). 계좌를 다시 연결해 인증을 재개시한다 |
| 409 | `IDEMPOTENCY_KEY_REUSED` | 같은 키·다른 지문 |
| 422 | `AUTH_CODE_MISMATCH` | 인증코드 불일치(`A1088`) |
| 429 | `RATE_LIMITED` | 인증 시도 제한 초과 |
| 503 | `PROVIDER_UNAVAILABLE` / `PROVIDER_RESULT_UNKNOWN` | 제공자 실패·미확정 |

- **요구사항**: AP-REG-008, AP-PAY-008, AP-NOTIFY-001, AP-ORDER-004, AP-ORDER-007

---

## 3. 자동구매 에이전트 API

에이전트는 데이터 한 줄이며 스레드·큐를 갖지 않는다. 이 절의 엔드포인트는 그 한 줄의 조건과 상태를 다루고, 매칭 실행 자체는 내부 트리거다(§6.2).

**공통 소유 조건**: `agent.user_id = :authUserId`. 불일치는 403 `FORBIDDEN`이고, 어느 사용자에게도 없는 `agentId`는 404 `AGENT_NOT_FOUND`다.

### 3.1 에이전트 표현

```json
{
  "id": 4821,
  "status": "ACTIVE",
  "version": 0,
  "performanceId": 101,
  "sessionId": null,
  "maxUnitPrice": 120000,
  "quantity": 2,
  "paymentMethodId": 7,
  "paymentMethod": {
    "id": 7,
    "alias": "신한 자동결제",
    "maskedNumber": "100576******8098",
    "status": "ACTIVE"
  },
  "seatType": "RESERVED",
  "seatGrades": ["VIP"],
  "floors": [1],
  "maxFrontNumber": 15,
  "adjacentOnly": true,
  "deliveryMethods": ["PIN", "ONSITE"],
  "minSellerTrustScore": 4.0,
  "expiresAt": "2026-08-26T18:00:00+09:00",
  "createdAt": "2026-08-26T15:12:44+09:00",
  "orderId": null,
  "payment": null
}
```

- 복수 선택 조건 `seatGrades`·`floors`·`deliveryMethods`는 **절대 `null`이 아니다.** `[]`가 제한 없음이고 비어 있지 않은 배열은 그중 하나 일치다.
- `sessionId`·`seatType`·`maxFrontNumber`·`minSellerTrustScore`의 `null`과 `adjacentOnly = false`가 제한 없음이다.
- `orderId`는 `status = DONE`일 때만 non-null이다. `payment`는 결제가 시작된 뒤 §1.13의 사용자 노출 상태(`AWAITING_RESULT`·`UNDER_REVIEW`·`PAID`·`FAILED`·`OFFSET_BY_REFUND`)로 채워진다.
- `createdAt`은 우선순위 축이다. 수정·연장은 이 값을 현재 시각으로 갱신해 대기열 뒤로 이동시킨다(AP-REG-004).

### 3.2 공통 도메인 검증

아래 검증은 생성·수정·연장·재생성에 동일하게 적용한다. 위반은 `422 VALIDATION_FAILED`이며 `fieldErrors`에 개별 코드를 담는다.

| `fieldErrors[].code` | 규칙 | 근거 |
|---|---|---|
| `PERFORMANCE_NOT_FOUND` | `performanceId`가 존재해야 한다 | AP-REG-001 |
| `SESSION_NOT_IN_PERFORMANCE` | `sessionId`는 해당 공연의 회차여야 한다 | ERD §3.8 |
| `MAX_UNIT_PRICE_INVALID` | `maxUnitPrice`는 1 이상 정수 KRW이며 1,000원 단위다. `quantity >= 1`과 함께 **자동구매 승인 금액 `payment.total_amount >= 2`를 보장**한다(ERD §4.5). 이 하한이 §4.3의 1원 항목 제외 규칙을 성립시킨다 | AP-REG-001, AP-PAY-002 |
| `QUANTITY_INVALID` | `quantity`는 1 이상 정수 | AP-MATCH-007 |
| `SEAT_TYPE_INVALID` | `seatType`은 `RESERVED`·`STANDING`·`null` | 요구사항 §3.2 |
| `SEAT_GRADE_INVALID` | `seatGrades` 항목은 문자열이며 배열은 `null`이 아니다 | AP-MATCH-006 |
| `FLOOR_REQUIRES_RESERVED_SEAT_TYPE` | `floors`가 비어 있지 않으면 `seatType = RESERVED` | 설계 §7.2 |
| `FRONT_NUMBER_REQUIRES_SEAT_TYPE` | `maxFrontNumber`는 `seatType`이 non-null일 때만 입력 가능 | AP-REG-001, 설계 §7.2 |
| `ADJACENCY_NOT_APPLICABLE` | `adjacentOnly = true`는 `seatType = RESERVED AND quantity >= 2` | AP-MATCH-005 |
| `DELIVERY_METHOD_INVALID` | `deliveryMethods` 항목은 `PIN`·`ONSITE`·`SHIPPING`·`OTHER` | 요구사항 §3.2 |
| `TRUST_SCORE_OUT_OF_RANGE` | `minSellerTrustScore`는 0.00–5.00 | ERD §3.8 |
| `EXPIRES_AT_OUT_OF_RANGE` | `expiresAt <= min(now + 24h, 공연 마지막 회차 시작시각)`이고 `expiresAt > now` | AP-REG-003 |
| `ZONE_NOT_A_CONDITION` | 구역(`zone`) 필드는 에이전트 조건에 존재하지 않는다. 보내면 거부한다 | 설계 §7.2 |

결제수단 검증은 값 검증이 아니라 상태 검증이므로 422가 아니다.

- 부재: `404 PAYMENT_METHOD_NOT_FOUND` / 타인 소유: `403 FORBIDDEN`
- `REVOKED`이거나 `subscription_id IS NULL`이거나 해지 지연 중: `409 PAYMENT_METHOD_INVALID`

**등록 시 카드 한도·결제 가능 금액을 조회하지 않는다**(AP-REG-002). 한도는 체결 시각의 승인 호출에서만 판단하며 한도 초과는 AP-PAY-004의 명확한 실패로 처리한다.

### POST /api/automatic-purchases

자동구매 에이전트를 등록한다.

- **액터**: `USER`(구매자)
- **소유 조건**: 생성 결과는 인증 사용자 소유로 고정한다.
- **헤더**: `Authorization` 필수, `Idempotency-Key` 필수(스코프 `CREATE:/api/automatic-purchases`)
- **`version`**: 없음. 새 행은 `version = 0`, `status = ACTIVE`로 생성한다.

요청 — 전체 필드

```json
{
  "performanceId": 101,
  "sessionId": null,
  "maxUnitPrice": 120000,
  "quantity": 2,
  "paymentMethodId": 7,
  "seatType": "RESERVED",
  "seatGrades": ["VIP"],
  "floors": [1],
  "maxFrontNumber": 15,
  "adjacentOnly": true,
  "deliveryMethods": ["PIN", "ONSITE"],
  "minSellerTrustScore": 4.0,
  "expiresAt": "2026-08-26T18:00:00+09:00"
}
```

| 필드 | 필수 | 생략 시 |
|---|---|---|
| `performanceId`, `maxUnitPrice`, `quantity`, `paymentMethodId`, `expiresAt` | Y | 422 `VALIDATION_FAILED` |
| `sessionId` | N | `null` = 전 회차 |
| `seatType` | N | `null` = 둘 다 허용 |
| `seatGrades`, `floors`, `deliveryMethods` | N | `[]` = 제한 없음 |
| `maxFrontNumber` | N | `null` = 제한 없음 |
| `adjacentOnly` | N | `false` = 제한 없음 |
| `minSellerTrustScore` | N | `null` = 제한 없음 |

응답 `201 Created` — §3.1의 에이전트 표현 그대로, `version = 0`. **`status`는 생성 시점 값이 아니라 즉시 탐색이 끝난 뒤의 해소된 상태다**(아래 표).

| 즉시 탐색 결과 | 응답 `status` | 응답 `payment` / `orderId` |
|---|---|---|
| 체결 매물 없음 | `ACTIVE` | `payment: null`, `orderId: null` |
| 체결되어 승인이 성공 | `DONE` | `payment.state = PAID`, `orderId` non-null |
| 체결되었으나 승인이 명확히 거절 | `PAYMENT_FAILED` | `payment.state = FAILED`, `orderId: null` |
| 체결되었고 제공자 응답이 불명확해 대사가 필요 | `PAYMENT_PENDING` | `payment.state = AWAITING_RESULT`, `orderId: null` |

부수 효과와 순서

1. 검증 통과 후 `agent` 행을 `status = ACTIVE`, `version = 0`으로 커밋한다. 이 트랜잭션의 외부 호출은 없다(제공자 호출 0회, `financial_operation` 0건).
2. 커밋 이후(`afterCommit`) **에이전트 활성화 트리거**로 기존 매물을 즉시 탐색한다(AP-MATCH-001). 매칭은 매물을 `listing.created_at, listing.id` 순으로 확인하고 각 매물에서 에이전트 우선순위를 다시 적용한다(AP-MATCH-003).
3. 매칭이 체결되면 매물 행 잠금 안에서 `agent ACTIVE → PAYMENT_PENDING` 조건부 갱신이 1행일 때만 결제가 진행된다(AP-MATCH-008). 이어지는 카드 승인은 §1.7의 마커 절차로 정확히 1회다.
4. **응답은 이 즉시 탐색이 끝난 뒤에 반환한다.** 따라서 위 표의 해소된 상태를 싣는다. 제공자 대사가 필요한 경우에만 `PAYMENT_PENDING`으로 남으며, 그 이후의 확정(`DONE` 또는 `PAYMENT_FAILED`)은 알림과 `GET /api/automatic-purchases/{agentId}`로 확인한다. 정본 흐름은 SEQ-01이다.

오류

| HTTP | `code` | 조건 |
|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | 멱등키 누락 |
| 403 | `FORBIDDEN` | 타인 소유 결제수단 |
| 404 | `PAYMENT_METHOD_NOT_FOUND` | 어느 사용자에게도 없는 결제수단 |
| 409 | `PAYMENT_METHOD_INVALID` | 결제수단이 `REVOKED`·식별자 미확정·해지 지연 중 |
| 409 | `IDEMPOTENCY_KEY_REUSED` | 같은 키·다른 지문 |
| 422 | `VALIDATION_FAILED` | §3.2 검증 실패 |

- **요구사항**: AP-REG-001, AP-REG-002, AP-REG-003, AP-MATCH-001, AP-MATCH-003, AP-MATCH-005, AP-MATCH-006, AP-MATCH-007, AP-PAY-009

### GET /api/automatic-purchases

본인 에이전트 목록을 조회한다.

- **액터**: `USER`
- **소유 조건**: `agent.user_id = :authUserId`인 행만 반환한다.
- **쿼리**: `status`(반복 가능, 예: `status=ACTIVE&status=PAYMENT_PENDING`), `performanceId`, `cursor`, `limit`(기본 20, 최대 100)
- **정렬**: `created_at DESC, id DESC`

응답 `200 OK`

```json
{
  "items": [
    {
      "id": 4821,
      "status": "ACTIVE",
      "version": 0,
      "performanceId": 101,
      "sessionId": null,
      "maxUnitPrice": 120000,
      "quantity": 2,
      "paymentMethodId": 7,
      "seatType": "RESERVED",
      "seatGrades": ["VIP"],
      "floors": [1],
      "maxFrontNumber": 15,
      "adjacentOnly": true,
      "deliveryMethods": ["PIN", "ONSITE"],
      "minSellerTrustScore": 4.0,
      "expiresAt": "2026-08-26T18:00:00+09:00",
      "createdAt": "2026-08-26T15:12:44+09:00",
      "orderId": null,
      "payment": null
    },
    {
      "id": 4790,
      "status": "PAYMENT_FAILED",
      "version": 1,
      "performanceId": 101,
      "sessionId": 733,
      "maxUnitPrice": 90000,
      "quantity": 1,
      "paymentMethodId": 7,
      "seatType": null,
      "seatGrades": [],
      "floors": [],
      "maxFrontNumber": null,
      "adjacentOnly": false,
      "deliveryMethods": [],
      "minSellerTrustScore": null,
      "expiresAt": "2026-08-26T14:00:00+09:00",
      "createdAt": "2026-08-26T11:02:10+09:00",
      "orderId": null,
      "payment": { "id": 33001, "state": "FAILED", "totalAmount": 90000 }
    }
  ],
  "nextCursor": null,
  "hasNext": false
}
```

조회 전용이며 상태를 바꾸지 않는다. 오류: 401, 400 `MALFORMED_REQUEST`, 422 `VALIDATION_FAILED`(`limit`·`status` 값 오류).

- **요구사항**: AP-REG-005(종결 상태는 조회만), AP-NOTIFY-003(비밀값 없는 상태 표시)

### GET /api/automatic-purchases/{agentId}

에이전트 하나를 상세 조회한다.

- **액터**: `USER`
- **소유 조건**: `agent.id = :agentId AND user_id = :authUserId`

응답 `200 OK` — §3.1의 표현에 결제·주문 요약을 더한다.

```json
{
  "id": 4835,
  "status": "PAYMENT_PENDING",
  "version": 1,
  "performanceId": 101,
  "sessionId": 733,
  "maxUnitPrice": 120000,
  "quantity": 2,
  "paymentMethodId": 7,
  "paymentMethod": {
    "id": 7,
    "alias": "신한 자동결제",
    "maskedNumber": "100576******8098",
    "status": "ACTIVE"
  },
  "seatType": "RESERVED",
  "seatGrades": ["VIP", "R"],
  "floors": [1, 2],
  "maxFrontNumber": null,
  "adjacentOnly": true,
  "deliveryMethods": ["PIN"],
  "minSellerTrustScore": 4.0,
  "expiresAt": "2026-08-26T20:00:00+09:00",
  "createdAt": "2026-08-26T16:41:03+09:00",
  "orderId": null,
  "payment": {
    "id": 33012,
    "state": "AWAITING_RESULT",
    "unitPrice": 105000,
    "quantity": 2,
    "shippingFee": 0,
    "totalAmount": 210000,
    "listingId": 5120
  },
  "allowedActions": []
}
```

- `allowedActions`는 §1.13의 "허용 다음 행동"을 그대로 반영한다. `ACTIVE`는 `["PATCH", "EXTEND", "CANCEL"]`, `PAYMENT_PENDING`은 `[]`, 종결 상태는 `["RECREATE"]`다.
- `payment.state`는 사용자 노출 상태다. `REQUESTED`·`UNKNOWN`은 모두 `AWAITING_RESULT`으로만 보이고 기관거래고유번호·내부 요청 ID·제공자 응답은 노출하지 않는다.

오류: 404 `AGENT_NOT_FOUND`(어느 사용자에게도 없음), 403 `FORBIDDEN`(타인 소유), 401.

- **요구사항**: AP-REG-005, AP-PAY-005, AP-PAY-007, AP-NOTIFY-003

### PATCH /api/automatic-purchases/{agentId}

`ACTIVE` 에이전트의 조건·최대가격·매수·카드·만료시각을 수정한다.

- **액터**: `USER`
- **소유 조건**: `agent.id = :agentId AND user_id = :authUserId`
- **헤더**: `Authorization` 필수. 외부 호출이 없으므로 `Idempotency-Key`는 요구하지 않는다.
- **`version`**: 필수

요청 — 보낸 필드만 갱신한다. 복수 선택 조건을 비우려면 `[]`를, 스칼라 조건을 비우려면 `null`을 명시한다.

```json
{
  "version": 0,
  "maxUnitPrice": 135000,
  "seatGrades": ["VIP", "R"],
  "floors": [],
  "maxFrontNumber": null,
  "deliveryMethods": ["PIN", "SHIPPING"],
  "expiresAt": "2026-08-26T21:00:00+09:00"
}
```

응답 `200 OK` — 갱신된 §3.1 표현. `version`이 1 증가하고 `createdAt`이 현재 시각으로 갱신된다.

```json
{
  "id": 4821,
  "status": "ACTIVE",
  "version": 1,
  "performanceId": 101,
  "sessionId": null,
  "maxUnitPrice": 135000,
  "quantity": 2,
  "paymentMethodId": 7,
  "seatType": "RESERVED",
  "seatGrades": ["VIP", "R"],
  "floors": [],
  "maxFrontNumber": null,
  "adjacentOnly": true,
  "deliveryMethods": ["PIN", "SHIPPING"],
  "minSellerTrustScore": 4.0,
  "expiresAt": "2026-08-26T21:00:00+09:00",
  "createdAt": "2026-08-26T17:05:22+09:00",
  "orderId": null,
  "payment": null
}
```

상태·version 선행조건

- `status = 'ACTIVE'`가 아니면 `409 AGENT_NOT_MUTABLE`이다. `PAYMENT_PENDING`과 모든 종결 상태(`DONE`, `PAYMENT_FAILED`, `PAYMENT_METHOD_INVALID`, `CANCELLED`, `EXPIRED`)가 여기에 해당한다. **어떤 상태도 바꾸지 않는다**(AP-REG-005).
- `version` 불일치는 `409 VERSION_CONFLICT`다.
- `paymentMethodId`를 바꾸면 §3.2의 결제수단 상태 검증을 다시 수행한다.
- `expiresAt`은 **요청 시각을 기준으로** `min(now + 24h, 공연 마지막 회차 시작시각)` 이내여야 한다.

부수 효과

1. 조건 갱신, `created_at = now`, `version + 1`을 한 트랜잭션에 기록한다. `created_at` 갱신은 우선순위 대기열 뒤로 이동시키며, 반복 수정으로 1순위를 영구 점유하는 것을 막는다(AP-REG-004).
2. 커밋 이후 에이전트 활성화 트리거로 매칭을 다시 실행한다(AP-MATCH-001).
3. 외부 호출 0회, `financial_operation` 0건, 알림 없음.

오류: 403 `FORBIDDEN`(타인 소유 에이전트·결제수단), 404 `AGENT_NOT_FOUND`, 409 `AGENT_NOT_MUTABLE`, 409 `VERSION_CONFLICT`, 409 `PAYMENT_METHOD_INVALID`, 404 `PAYMENT_METHOD_NOT_FOUND`, 422 `VALIDATION_FAILED`, 400 `VERSION_REQUIRED`.

- **요구사항**: AP-REG-003, AP-REG-004, AP-REG-005, AP-MATCH-001, AP-MATCH-003, AP-MATCH-006

### POST /api/automatic-purchases/{agentId}/extend

`ACTIVE` 에이전트의 만료시각을 연장한다.

- **액터**: `USER`
- **소유 조건**: `agent.id = :agentId AND user_id = :authUserId`
- **헤더**: `Authorization` 필수. 외부 호출이 없으므로 `Idempotency-Key`는 요구하지 않는다.
- **`version`**: 필수

요청

```json
{ "version": 1, "expiresAt": "2026-08-27T09:00:00+09:00" }
```

응답 `200 OK`

```json
{
  "id": 4821,
  "status": "ACTIVE",
  "version": 2,
  "expiresAt": "2026-08-27T09:00:00+09:00",
  "createdAt": "2026-08-26T17:22:40+09:00"
}
```

응답은 변경된 필드와 식별자만 담는 축약 표현이다. 전체 조건은 `GET /api/automatic-purchases/{agentId}`로 조회한다.

상태·version 선행조건

- `status = 'ACTIVE'`가 아니면 `409 AGENT_NOT_MUTABLE`이다.
- `version` 불일치는 `409 VERSION_CONFLICT`다.
- `expiresAt`은 **연장 요청 시각을 기준으로** 다시 `min(now + 24h, 공연 마지막 회차 시작시각)` 이내여야 한다. 위반은 422 `EXPIRES_AT_OUT_OF_RANGE`다. 화면은 `10분 / 30분 / 1시간 / 3시간` 빠른 선택과 직접 입력을 제공한다.

부수 효과: `expires_at` 갱신, `created_at = now`, `version + 1`을 한 트랜잭션에 기록하고 커밋 이후 매칭을 다시 실행한다. 외부 호출 0회. **자동 연장은 존재하지 않는다**(AP-REG-006).

오류: 403 `FORBIDDEN`(타인 소유), 404 `AGENT_NOT_FOUND`, 409 `AGENT_NOT_MUTABLE`, 409 `VERSION_CONFLICT`, 422 `VALIDATION_FAILED`, 400 `VERSION_REQUIRED`.

- **요구사항**: AP-REG-003, AP-REG-004, AP-REG-005, AP-REG-006, AP-MATCH-001, AP-MATCH-003

### DELETE /api/automatic-purchases/{agentId}

`ACTIVE` 에이전트를 취소한다.

- **액터**: `USER`
- **소유 조건**: `agent.id = :agentId AND user_id = :authUserId`
- **헤더**: `Authorization` 필수. 외부 호출이 없으므로 `Idempotency-Key`는 요구하지 않는다.
- **쿼리**: `version` 필수(본문이 없는 메서드이므로 쿼리로 보낸다). 예: `DELETE /api/automatic-purchases/4821?version=2`

응답 `200 OK`

```json
{ "id": 4821, "status": "CANCELLED", "version": 3 }
```

상태 선행조건: `status = 'ACTIVE'`만 취소 가능하다. `PAYMENT_PENDING`과 종결 상태는 `409 AGENT_NOT_MUTABLE`이며 상태를 바꾸지 않는다(AP-REG-005). `version` 불일치는 409 `VERSION_CONFLICT`다.

부수 효과: `status = CANCELLED`, `version + 1`. 외부 호출 0회, 알림 없음. **일시정지는 존재하지 않으므로** 잠시 멈추려면 취소하고 다시 등록한다. 새 에이전트는 새 `created_at`으로 우선순위를 받는다(AP-REG-006). `POST /api/automatic-purchases/{agentId}/pause` 같은 경로는 존재하지 않으므로 404다.

오류: 403 `FORBIDDEN`(타인 소유), 404 `AGENT_NOT_FOUND`, 409 `AGENT_NOT_MUTABLE`, 409 `VERSION_CONFLICT`, 400 `VERSION_REQUIRED`.

- **요구사항**: AP-REG-005, AP-REG-006

### POST /api/automatic-purchases/{agentId}/recreate

종결된 에이전트의 조건을 복사해 **새 에이전트를 생성한다.** 수정 명령이 아니라 별개의 생성 명령이다.

- **액터**: `USER`
- **소유 조건**: 원본 `agent.id = :agentId AND user_id = :authUserId`
- **헤더**: `Authorization` 필수, `Idempotency-Key` 필수(스코프 `CREATE:/api/automatic-purchases/{agentId}/recreate`)
- **`version`**: **요구하지 않는다.** 원본을 변경하지 않으므로 낙관적 잠금 대상이 없다.

요청

```json
{
  "expiresAt": "2026-08-27T02:00:00+09:00",
  "paymentMethodId": 9
}
```

| 필드 | 필수 | 설명 |
|---|---|---|
| `expiresAt` | Y | 원본의 만료시각은 이미 지났을 수 있으므로 항상 새로 지정한다. §3.2의 두 상한을 요청 시각 기준으로 검증한다 |
| `paymentMethodId` | N | 생략하면 원본의 결제수단을 그대로 쓴다. 어느 경우든 `ACTIVE` + 식별자 확정 + 해지 지연 아님을 검증한다 |

그 외 조건(`performanceId`, `sessionId`, `maxUnitPrice`, `quantity`, `seatType`, `seatGrades`, `floors`, `maxFrontNumber`, `adjacentOnly`, `deliveryMethods`, `minSellerTrustScore`)은 원본에서 그대로 복사한다. 조건을 바꾸려면 재생성 후 `PATCH`를 호출한다.

응답 `201 Created`

```json
{
  "id": 4902,
  "sourceAgentId": 4790,
  "status": "ACTIVE",
  "version": 0,
  "performanceId": 101,
  "sessionId": 733,
  "maxUnitPrice": 90000,
  "quantity": 1,
  "paymentMethodId": 9,
  "seatType": null,
  "seatGrades": [],
  "floors": [],
  "maxFrontNumber": null,
  "adjacentOnly": false,
  "deliveryMethods": [],
  "minSellerTrustScore": null,
  "expiresAt": "2026-08-27T02:00:00+09:00",
  "createdAt": "2026-08-26T17:44:02+09:00",
  "orderId": null,
  "payment": null
}
```

새 `id`, `version = 0`, 현재 시각의 새 `createdAt`으로 생성한다. **원본은 종결 상태와 `version`을 그대로 유지한다.**

상태 선행조건

- 원본 상태가 `PAYMENT_FAILED`, `PAYMENT_METHOD_INVALID`, `CANCELLED`, `EXPIRED` 중 하나여야 한다.
- 그 외 상태(`ACTIVE`, `PAYMENT_PENDING`, `DONE`)는 `409 AGENT_NOT_RECREATABLE`이며 아무것도 생성하지 않는다.
- 결제수단이 `REVOKED`·식별자 미확정·해지 지연 중이면 `409 PAYMENT_METHOD_INVALID`이며 생성하지 않는다.

부수 효과: 새 `agent` 행 커밋, 커밋 이후 에이전트 활성화 트리거로 매칭 실행. 외부 호출 0회. **자동 재생성은 존재하지 않으며 재생성은 언제나 사용자 호출이다**(AP-REG-006).

오류

| HTTP | `code` | 조건 |
|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | 멱등키 누락 |
| 403 | `FORBIDDEN` | 타인 소유 원본 에이전트 또는 타인 소유 결제수단 |
| 404 | `AGENT_NOT_FOUND` | 어느 사용자에게도 없는 원본 에이전트 |
| 404 | `PAYMENT_METHOD_NOT_FOUND` | 어느 사용자에게도 없는 결제수단 |
| 409 | `AGENT_NOT_RECREATABLE` | 원본 상태가 재생성 허용 목록에 없음 |
| 409 | `PAYMENT_METHOD_INVALID` | 결제수단 상태 불가 |
| 409 | `IDEMPOTENCY_KEY_REUSED` | 같은 키·다른 지문 |
| 422 | `VALIDATION_FAILED` | `expiresAt` 등 §3.2 검증 실패 |

- **요구사항**: AP-REG-001, AP-REG-002, AP-REG-003, AP-REG-006, AP-REG-007, AP-MATCH-001, AP-MATCH-003, AP-PAY-004(실패 후 재등록 경로), AP-PAY-009

---

## 4. 구매·주문·결제 API

세 결제 경로(자동구매, 수동구매, 제안가 결제)는 승인 후 공통 `payment`·`order` 흐름으로 합류한다(AP-PAY-010). 자동구매는 매칭 서비스가 시작하므로 HTTP 엔드포인트가 없고, 수동구매와 제안가 결제만 이 절의 두 엔드포인트를 쓴다.

### 4.1 매물 행 잠금 경쟁 규칙

- 수동구매, 제안가 결제, 예약 만료, 자동 매칭은 **모두 같은 `listing` 행에 `SELECT ... FOR UPDATE`를 걸고 지나간다.** 먼저 잠금을 잡은 경로만 체결하고 진 쪽은 바뀐 상태를 보고 종료한다.
- 진 수동 구매자는 `409 LISTING_NOT_AVAILABLE`을 받는다. 밀린 에이전트에게는 알림을 보내지 않는다.
- **매물 등록·수정이 촉발한 자동 매칭은 같은 매물에 대한 동시 수동 구매를 이긴다.** 근거는 그 매칭이 매물 등록·수정 트랜잭션 안에서, 이미 매물 행 잠금을 보유한 상태로 실행된다는 것이다. 그 경쟁에서는 자동 매칭이 항상 먼저 잠금을 보유한다(AP-MATCH-008).
- 그 외 일반 경쟁(에이전트 트리거 매칭, 복구 스캔, 두 수동 구매자)은 먼저 잠금을 잡은 쪽이 이긴다.
- 매물당 주문 하나(`ux_order_listing`), 결제당 주문 하나(`ux_order_payment`), 에이전트당 결제·주문 하나(`ux_payment_agent`·`ux_order_agent`)가 마지막 방어선이다.

### 4.2 부분 구매가 없다는 사실의 API 표현

매수는 정확히 일치해야 하고 부분 구매는 금지된다(AP-MATCH-007). 따라서 구매 요청에 `quantity` 파라미터가 **없다.** 매물의 `quantity` 전체가 거래 단위다. 부분 구매를 시도하는 경로(`/api/listings/{listingId}/purchase/partial` 등)는 존재하지 않으므로 404다.

### 4.3 제공자 응답 분류와 경로별 불명확 응답 대사 계약

**(1) 응답 분류.** 승인 호출의 결과를 세 갈래 중 어디로 넣을지는 **아래 표 하나로 결정한다.** 이 분류는 구현 재량이 아니다.

| 관측한 것 | 분류 | 후속 |
|---|---|---|
| 응답 Header `responseCode = H0000` | `SUCCEEDED` | AP-PAY-003 |
| 문서화된 업무 거절 코드 — 자동구매(`paySubscriptionNow`): `E4014`, `E4030`, `E4031`, `E4032`, `E4036`, `E4037`, `E4038`, `E4039`, `E4045`, `E4046`, `E4047`, `E4100`, `E4101` | `FAILED`(명확한 거절) | AP-PAY-004 |
| 문서화된 업무 거절 코드 — 수동·제안(`createCreditCardTransaction`): `A1054`(카드번호), `A1055`(CVC), `A1056`(가맹점 ID), `A1057`(결제 금액) | `FAILED`(명확한 거절) | AP-PAY-004. 엔드포인트 14·15의 `422 PAYMENT_DECLINED`가 이 네 코드로 도달 가능한 유일한 경로다 |
| **그 밖의 모든 것** — 타임아웃, 연결 실패·전송 오류, HTTP 5xx, 본문 파싱 실패·필드 누락, `H1000`~`H1010` 헤더 계열, `Q1000`·`Q1001`, 목록에 없는 미지의 코드 | `UNKNOWN` | AP-PAY-005 → 아래 (2)의 경로별 대사 |

**기본값은 `UNKNOWN`이며 `FAILED`가 아니다.** 위 `FAILED` 목록에 정확히 들어맞지 않는 응답은 예외 없이 `UNKNOWN`으로 떨어진다.

근거: 두 오분류의 비용이 대칭이 아니다. 실제로는 성공했거나 결과를 알 수 없는 건을 `FAILED`로 적으면 매물이 즉시 `AVAILABLE`로 풀려 다른 구매자에게 팔리고, 에이전트는 `PAYMENT_FAILED`로 종결한다. 두 상태 모두 나가는 전이가 없으므로 **되돌릴 수 없고**, 구매자는 대금이 빠져나간 채 매물을 잃는다. 반대로 실제로는 실패한 건을 `UNKNOWN`으로 적으면 매물이 최대 120초 동안 `PAYMENT_PENDING`에 묶였다가 이력 조회로 정확히 확정되거나 관리자 대사로 넘어갈 뿐이다. 비가역적 손실과 지연 사이의 선택이므로 **모르는 것은 전부 `UNKNOWN`** 이다.

전송 계층 오류를 `UNKNOWN`으로 넣는 이유도 같다. 연결 실패는 원 요청이 제공자에 도달했는지 알려 주지 않는다. 도달 여부가 **확인된** 경우에만 `503 PROVIDER_UNAVAILABLE`(미도달 확정)을 쓰고, 그 밖에는 `503 PROVIDER_RESULT_UNKNOWN`이다(§1.12).

**(2) 경로별 대사.** `UNKNOWN` 결제의 복구 경로는 **결제 경로에 따라 다르다.** 제공자 조회 API가 요구하는 입력이 다르기 때문이며, 이 차이는 설계 선택이 아니라 계약의 결과다.

| 경로 | 조회 API | 대사 축 | 스케줄러 폴링 | `UNKNOWN` 이후 |
|---|---|---|---|---|
| 자동구매(`agent_id` non-null, 정기결제 즉시 결제) | `inquireSubscriptionHistory` | (구독, 결제일, 금액) + 승인 직전 사전 이력 건수 스냅샷. **금액 1원 항목은 축에서 제외한다**(아래) | `unknown_since`로부터 5·15·30·60·120초, 최대 5회 | 판별되면 성공·실패 확정, 120초까지 판별 불가면 `payment`만 `REVIEW_REQUIRED` |
| 수동구매·제안가 결제(`agent_id` NULL, 일반 카드 결제) | 없음 | — | **없음(0회)** | **즉시 `REVIEW_REQUIRED`** |

**제공자 스스로 일으키는 월 정기 청구의 배제**: GETIT이 만드는 정기결제 서비스는 `monthlyPrice = 1`(KRW 센티널), `billingCycle = MONTHLY`, `endDate` 미지정으로 등록한다(§2 등록 부수 효과). 따라서 제공자가 자체 일정으로 일으키는 청구는 **금액이 정확히 1원**이고, GETIT이 발행하는 승인은 **항상 1원보다 크다** — 불변식 `payment.total_amount >= 2`(ERD §4.5, §3.2 `MAX_UNIT_PRICE_INVALID`)가 이를 보장한다. 대사는 (구독, 결제일, 금액) 축에서 금액이 일치하는 항목만 세므로 이 1원 청구는 건수 스냅샷 비교를 오염시키지 않는다. 월 1원의 잔여 청구가 샌드박스에 남는 것은 수용된 한계다(제공자 계약 문서 §정기결제 등록).

**수동·제안 경로에 서버 측 조회가 없는 이유**: `inquireCreditCardTransactionList`는 카드번호 원문과 CVC를 요구하는데 GETIT은 둘 다 저장하지 않는다(설계 §3.1의 고정 제약). 그 값은 사용자 결제 화면 세션에만 존재하므로 **스케줄러가 나중에 조회할 수단이 원천적으로 없다.** 대안으로 카드 원문을 보관하는 선택지는 고정 제약 위반이므로 존재하지 않는다.

그 결과 수동·제안 경로의 불명확 응답은 다음과 같이 처리한다.

- durable 마커가 이미 커밋되어 있으므로 **재승인은 어떤 경우에도 하지 않는다.** 이 금지는 두 경로에 동일하다.
- 결제를 `UNKNOWN`으로 기록한 뒤 **같은 결과 트랜잭션 안에서** 폴링 없이 곧바로 `REVIEW_REQUIRED`로 전이시킨다(`unknown_since`는 기록하되 조회 일정은 잡지 않는다). 매물은 `PAYMENT_PENDING`에 머물러 재판매되지 않는다. 그 커밋 이후에 만들어지는 202 응답은 이미 `paymentState = UNDER_REVIEW`다.
- 확정 근거는 서버 밖에서 확보한다. 관리자가 제공자 콘솔·정산 대사 등 out-of-band 증빙으로 판단해 `POST /api/admin/payments/{paymentId}/reconcile`로 정상 성공·실패 전이를 기록한다.
- 따라서 `GET /api/admin/payments/review-required` 목록에서 `path = MANUAL` 항목은 `lookupChildCount = 0`으로 나타나며 120초를 기다리지 않고 등장한다.

### POST /api/listings/{listingId}/purchase

`AVAILABLE` 매물을 일반 카드 결제로 즉시 구매한다(수동구매).

- **액터**: `USER`(구매자). 자신의 매물은 구매할 수 없다.
- **소유 조건**: `listing.status = 'AVAILABLE' AND listing.deleted_at IS NULL AND listing.seller_id <> :authUserId`. 판매자 자신의 호출은 `409 SELF_PURCHASE_FORBIDDEN`이다. 비활성(소프트 삭제)된 매물은 `409 LISTING_NOT_AVAILABLE`이다.
- **헤더**: `Authorization` 필수, `Idempotency-Key` 필수(스코프 `LISTING:5120`)
- **`version`**: 요구하지 않는다. 가격 보호는 `expectedUnitPrice`로 한다(더치 매물의 단가는 시간의 함수이므로 `version`이 바뀌지 않아도 값이 달라진다).

요청

```json
{
  "cardNo": "5520030000001177",
  "cvc": "417",
  "deliveryMethod": "SHIPPING",
  "expectedUnitPrice": 105000
}
```

| 필드 | 필수 | 검증 |
|---|---|---|
| `cardNo` | Y | 숫자 16자리. **저장하지 않고 응답·알림·로그에도 남기지 않는다** |
| `cvc` | Y | 숫자 3자리. **저장하지 않는다.** 일반 카드 결제 API가 요구하는 값이며 사용자 결제 화면 세션에서만 전달된다 |
| `deliveryMethod` | Y | 매물의 `delivery` 배열에 포함된 값이어야 한다. 아니면 422 `DELIVERY_METHOD_NOT_ALLOWED` |
| `expectedUnitPrice` | Y | 체결 시각에 계산한 단가와 다르면 409 `PRICE_CHANGED`(더치 하락 등) |

응답 `201 Created` — 승인이 명확히 성공한 경우

```json
{
  "orderId": 9107,
  "orderStatus": "PAID",
  "paymentId": 33020,
  "paymentState": "PAID",
  "listingId": 5120,
  "unitPrice": 105000,
  "quantity": 2,
  "shippingFee": 3000,
  "totalAmount": 213000,
  "deliveryMethod": "SHIPPING",
  "autoConfirmAt": "2026-08-29T20:00:00+09:00",
  "version": 0
}
```

응답 `202 Accepted` — 승인 응답이 불명확한 경우

```json
{
  "orderId": null,
  "orderStatus": null,
  "paymentId": 33020,
  "paymentState": "UNDER_REVIEW",
  "listingId": 5120,
  "unitPrice": 105000,
  "quantity": 2,
  "shippingFee": 3000,
  "totalAmount": 213000,
  "deliveryMethod": "SHIPPING"
}
```

**수동구매는 §4.3에 따라 서버 측 조회 수단이 없으므로 폴링 없이 곧바로 `payment`만 `REVIEW_REQUIRED`가 된다.** `UNKNOWN` 기록과 `REVIEW_REQUIRED` 전이는 같은 결과 트랜잭션 안에서 끝나고(`unknown_since`는 기록하되 조회 일정은 잡지 않는다) 그 커밋 이후에 응답을 만들므로, **202 스냅샷의 `paymentState`는 `AWAITING_RESULT`가 아니라 이미 전이된 `UNDER_REVIEW`다.** `listing`은 계속 `PAYMENT_PENDING`이며 관리자 대사를 기다린다. 재승인은 없다.

부수 효과와 순서

1. 선점 트랜잭션: `listing FOR UPDATE` → `AVAILABLE` 확인 → `listing PAYMENT_PENDING`, `payment REQUESTED`(`agent_id = NULL`, `payment_method_id = NULL`) 생성. 단가·매수·거래방식·배송비·총액을 스냅샷한다. 커밋.
2. `financial_operation(owner_type = PAYMENT, operation_type = CARD_AUTHORIZE, parent = NULL)`을 `PREPARED`로 커밋하며 `payment.provider_request_id`·`institution_tx_id`·`provider_request_started_at`을 함께 확정한다. `STARTED` 직후 `createCreditCardTransaction`을 **정확히 한 번** 호출한다.
3. 결과 트랜잭션: 성공 → `payment SUCCEEDED` + `order PAID` + `listing SOLD` 원자적 기록, `provider_transaction_id`에 `REC.transactionUniqueNo` 저장. 명확한 실패 → `payment FAILED` + `listing AVAILABLE`. 불명확 → `payment UNKNOWN`(`unknown_since` 기록) 후 같은 트랜잭션에서 `REVIEW_REQUIRED`(§4.3), `listing PAYMENT_PENDING` 유지.
4. 알림은 결과 트랜잭션 안에 웹 알림을 저장하고 커밋 이후 SMS를 발송한다(AP-NOTIFY-001·002).
5. **유실 응답의 서버 측 조회 복구는 없다.** `inquireCreditCardTransactionList`가 카드 원문·CVC를 요구하는데 GETIT은 저장하지 않기 때문이며, 따라서 이 경로는 `HISTORY_LOOKUP` 자식 작업을 만들지 않고 `REVIEW_REQUIRED`로 넘긴다(§4.3). **원 승인은 어떤 경우에도 재전송하지 않는다.**

멱등 동작: 같은 키·같은 지문의 재요청은 저장된 원 응답을 재생하고 새 결제를 만들지 않는다. 같은 키·다른 지문은 409 `IDEMPOTENCY_KEY_REUSED`다. 재생은 상태 검사보다 앞서므로 이미 `SOLD`가 된 매물에 대해서도 원 응답이 돌아온다.

오류

| HTTP | `code` | 조건 |
|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | 멱등키 누락 |
| 404 | `LISTING_NOT_FOUND` | 매물 부재 |
| 409 | `LISTING_NOT_AVAILABLE` | `AVAILABLE`이 아님 또는 행 잠금 경쟁 패배(자동 매칭·다른 구매자·예약) |
| 409 | `SELF_PURCHASE_FORBIDDEN` | 판매자 자신의 구매 |
| 409 | `PRICE_CHANGED` | `expectedUnitPrice` 불일치 |
| 409 | `IDEMPOTENCY_KEY_REUSED` | 같은 키·다른 지문 |
| 422 | `DELIVERY_METHOD_NOT_ALLOWED` | 매물이 허용하지 않는 거래방식 |
| 422 | `PAYMENT_DECLINED` | 제공자의 명확한 거절. 일반 카드 결제 경로에서는 `A1054`·`A1055`·`A1056`·`A1057` 네 코드가 이 응답의 유일한 근거다(§4.3 분류표). 그 밖의 응답은 거절이 아니라 `UNKNOWN`이다. `payment FAILED`, `listing AVAILABLE`로 복귀 |
| 422 | `CARD_NUMBER_INVALID` / `VALIDATION_FAILED` | 값 검증 실패 |
| 503 | `PROVIDER_UNAVAILABLE` | 원 요청 미도달이 확인된 연결 실패. `payment FAILED`, `listing AVAILABLE` |

- **요구사항**: AP-PAY-010, AP-PAY-009, AP-MATCH-007, AP-MATCH-008, AP-PAY-001, AP-PAY-003, AP-PAY-004, AP-PAY-005, AP-ORDER-001

### POST /api/price-offers/{priceOfferId}/purchase

수락된 가격제안의 제안가로 결제한다. 10분 예약 창 안에서만 가능하다.

- **액터**: `USER`(제안한 구매자)
- **소유 조건**: `price_offer.id = :priceOfferId AND price_offer.buyer_id = :authUserId`. 대상 매물은 `status = 'RESERVED' AND reserved_buyer_id = :authUserId`여야 한다.
- **헤더**: `Authorization` 필수, `Idempotency-Key` 필수(스코프 `PRICE_OFFER:2044`)
- **`version`**: 요구하지 않는다. 단가는 `price_offer.offered_price`로 고정되어 있어 가격 보호 필드가 필요 없다.

요청

```json
{
  "cardNo": "5520030000001177",
  "cvc": "417",
  "deliveryMethod": "PIN"
}
```

응답 `201 Created`

```json
{
  "orderId": 9112,
  "orderStatus": "PAID",
  "paymentId": 33024,
  "paymentState": "PAID",
  "priceOfferId": 2044,
  "listingId": 5133,
  "unitPrice": 88000,
  "quantity": 1,
  "shippingFee": 0,
  "totalAmount": 88000,
  "deliveryMethod": "PIN",
  "autoConfirmAt": "2026-08-30T15:00:00+09:00",
  "version": 0
}
```

승인 응답이 불명확하면 수동구매와 동일하게 `202 Accepted`이며 `listing`은 `PAYMENT_PENDING`으로 남는다. 제안가 결제도 일반 카드 결제이므로 **서버 측 조회 대사가 없고 §4.3에 따라 폴링 없이 곧바로 `REVIEW_REQUIRED`로 넘어가 관리자 대사로만 확정된다.** 따라서 202 스냅샷도 수동구매와 같이 `paymentState = UNDER_REVIEW`다. 재승인은 없다.

상태 선행조건

- `price_offer.status = 'ACCEPTED'`여야 한다. 그 외(`PENDING`·`PAID`·`REJECTED`·`WITHDRAWN`·`EXPIRED`)는 409 `PRICE_OFFER_NOT_PAYABLE`이다.
- `price_offer.expires_at`(10분 예약)이 지나지 않아야 한다. 지났으면 409 `RESERVATION_EXPIRED`이며, 예약 만료 스케줄러가 매물을 `AVAILABLE`로 복귀시키고 매칭을 재실행한다(AP-MATCH-001).
- 매물이 `RESERVED`가 아니거나 예약 구매자가 다르면 409 `LISTING_NOT_AVAILABLE`이다.

부수 효과: 수동구매와 동일한 3단계(선점 → `CARD_AUTHORIZE` 마커 후 1회 승인 → 결과 확정)를 수행하고, 추가로 성공 시 `price_offer.status = 'PAID'`를 같은 결과 트랜잭션에 기록한다. 단가는 `offered_price`이며 총액은 `offered_price × quantity + shippingFee`다.

오류: 수동구매의 오류 집합에서 `PRICE_CHANGED`·`SELF_PURCHASE_FORBIDDEN`을 제외하고 `403 FORBIDDEN`(타인의 가격제안), `404 PRICE_OFFER_NOT_FOUND`(어느 사용자에게도 없음), `409 PRICE_OFFER_NOT_PAYABLE`, `409 RESERVATION_EXPIRED`를 더한다.

- **요구사항**: AP-MATCH-001(예약 만료 트리거), AP-MATCH-008, AP-PAY-001, AP-PAY-005, AP-PAY-009, AP-PAY-010, AP-ORDER-001

### GET /api/orders/{orderId}

주문 상세를 조회한다. 자동구매·수동구매·제안가 결제 주문이 같은 표현을 쓴다.

- **액터**: `USER`(구매자 또는 판매자), `ADMIN`
- **소유 조건**: `order.buyer_id = :authUserId` 또는 `listing.seller_id = :authUserId`. `ADMIN`은 전체 조회가 가능하다. 그 외는 403 `FORBIDDEN`이고, 존재하지 않는 `orderId`는 404 `ORDER_NOT_FOUND`다.

응답 `200 OK` (구매자 시점)

```json
{
  "id": 9107,
  "status": "PAID",
  "version": 0,
  "buyerId": 4021,
  "sellerId": 3110,
  "listing": {
    "id": 5120,
    "performanceId": 101,
    "sessionId": 733,
    "sessionStartsAt": "2026-08-28T20:00:00+09:00",
    "seatType": "RESERVED",
    "seatGrade": "VIP",
    "floor": 1,
    "zone": "A",
    "rowNo": "12",
    "seatNumbers": [5, 7],
    "sellerAttestedAdjacent": true,
    "status": "SOLD"
  },
  "unitPrice": 105000,
  "quantity": 2,
  "shippingFee": 3000,
  "totalAmount": 213000,
  "deliveryMethod": "SHIPPING",
  "agentId": 4835,
  "payment": { "id": 33012, "state": "PAID" },
  "settlement": null,
  "refund": null,
  "dispute": null,
  "autoConfirmAt": "2026-08-29T20:00:00+09:00",
  "allowedActions": ["CONFIRM", "OPEN_DISPUTE"],
  "createdAt": "2026-08-26T16:42:07+09:00"
}
```

- `autoConfirmAt`은 `performance_session.starts_at + 24h`로 계산한 파생값이며 별도 컬럼이 아니다. 거래방식과 판매자의 발송 표시 시각은 이 값을 바꾸지 않는다(AP-ORDER-003).
- `settlement`는 판매자와 `ADMIN`에게만, `refund`는 구매자와 `ADMIN`에게만 노출한다. 각각 §1.13의 노출 상태(`REQUESTED`·`AWAITING_RESULT`·`SUCCEEDED`·`FAILED`·`UNDER_REVIEW`)를 쓴다.
- `allowedActions`는 §1.13의 허용 다음 행동을 요청자 역할로 필터한 값이다. 판매자 시점의 `PAID`는 `["MARK_TICKET_SENT", "CANCEL"]`, `TICKET_SENT`는 `[]`다.
- `unitPrice`는 `` `order`.price `` 컬럼의 API 표기다(§1.9).
- 기관거래고유번호·내부 요청 ID·제공자 거래 식별자·정기결제 식별자는 어떤 역할에도 노출하지 않는다.

오류: 403 `FORBIDDEN`(당사자가 아님), 404 `ORDER_NOT_FOUND`, 401.

- **요구사항**: AP-ORDER-001, AP-ORDER-003, AP-NOTIFY-003, AP-PAY-003

### GET /api/payments/{paymentId}

결제 하나의 사용자 안전 상태를 조회한다.

- **액터**: `USER`(결제 소유 구매자), `ADMIN`
- **소유 조건**: `payment.buyer_id = :authUserId` 또는 `ADMIN`. 그 외는 403 `FORBIDDEN`이고, 존재하지 않는 `paymentId`는 404 `PAYMENT_NOT_FOUND`다.

응답 `200 OK`

```json
{
  "id": 33012,
  "state": "UNDER_REVIEW",
  "unitPrice": 105000,
  "quantity": 2,
  "shippingFee": 0,
  "totalAmount": 210000,
  "listingId": 5120,
  "agentId": 4835,
  "orderId": null,
  "refundId": null,
  "nextAction": "관리자 확인 중입니다. 확인이 끝나면 알림으로 알려 드립니다.",
  "createdAt": "2026-08-26T16:42:07+09:00",
  "listingVersion": 3
}
```

`listingVersion`은 **`ADMIN` 요청에만 포함하는 필드**다. 구매자 응답에는 나타나지 않는다. 승인 보상 환불(`refund.order_id` NULL)은 소유 애그리게이트 루트가 주문이 아니라 매물이므로, 관리자가 `POST /api/admin/refunds/{refundId}/reconcile`에 넣을 `listingVersion`을 읽을 경로가 필요하다. 이 필드가 그 유일한 경로이며, `GET /api/admin/payments/review-required` 목록에도 같은 값이 있다(§1.6의 stale-read 가드).

`state`는 §1.13의 사용자 노출 상태다.

| 내부 `payment.status` | `state` | `nextAction` 문구 |
|---|---|---|
| `REQUESTED`, `UNKNOWN` | `AWAITING_RESULT` | 결제 결과를 확인하는 중입니다. |
| `SUCCEEDED` | `PAID` | 주문 상세에서 진행 상황을 확인하세요. |
| `FAILED` | `FAILED` | 카드 승인이 거절되었습니다. 카드를 확인하고 같은 조건으로 다시 등록할 수 있습니다. |
| `REVIEW_REQUIRED` | `UNDER_REVIEW` | 관리자 확인 중입니다. |
| `CANCELLED` | `OFFSET_BY_REFUND` | 환불이 완료되어 결제가 상쇄되었습니다. |

**비노출**: `institution_tx_id`, `provider_request_id`, `provider_transaction_id`, `provider_request_started_at`, `provider_pay_date`, `history_count_snapshot`, `unknown_since`, `idempotency_key`, `request_fingerprint`, 제공자 원문 응답. 실패 사유도 제공자 코드가 아니라 사용자 행동 안내로만 표현한다(AP-NOTIFY-003).

오류: 403 `FORBIDDEN`(당사자가 아님), 404 `PAYMENT_NOT_FOUND`, 401.

- **요구사항**: AP-PAY-005, AP-PAY-007, AP-NOTIFY-003, AP-ORDER-007

### POST /api/orders/{orderId}/ticket-sent

판매자가 티켓 발송·전달을 표시한다. 이행 표시일 뿐 구매확정이 아니다.

- **액터**: `USER`(판매자)
- **소유 조건**: `listing.seller_id = :authUserId`. 구매자·제3자 호출은 403 `FORBIDDEN`이고, 존재하지 않는 `orderId`는 404 `ORDER_NOT_FOUND`다.
- **헤더**: `Authorization` 필수. 외부 호출·정산·환불 생성이 없으므로 `Idempotency-Key`는 요구하지 않는다.
- **`version`**: 필수

요청

```json
{ "version": 0 }
```

응답 `200 OK`

```json
{ "id": 9107, "status": "TICKET_SENT", "version": 1, "autoConfirmAt": "2026-08-29T20:00:00+09:00" }
```

상태·version 선행조건: `status = 'PAID'`만 허용한다. 그 외는 409 `ORDER_NOT_MUTABLE`이며 상태를 바꾸지 않는다. `version` 불일치는 409 `VERSION_CONFLICT`다.

부수 효과: `status = TICKET_SENT`, `version + 1`. `settlement`을 만들지 않고 정산도 하지 않는다. 카드 승인금은 계속 논리적 에스크로다(AP-ORDER-001). `autoConfirmAt`은 바뀌지 않는다(AP-ORDER-003). 구매자 웹 알림 저장 후 커밋 이후 SMS 발송.

오류: 403 `FORBIDDEN`(판매자가 아님), 404 `ORDER_NOT_FOUND`, 409 `ORDER_NOT_MUTABLE`, 409 `VERSION_CONFLICT`, 400 `VERSION_REQUIRED`.

- **요구사항**: AP-ORDER-001, AP-ORDER-003, AP-NOTIFY-001

### POST /api/orders/{orderId}/confirm

구매자가 구매확정한다. **`settlement`을 만드는 명령이므로 `version`과 `Idempotency-Key`를 모두 요구한다.**

- **액터**: `USER`(구매자)
- **소유 조건**: `order.buyer_id = :authUserId`. 그 외는 403 `FORBIDDEN`이고, 존재하지 않는 `orderId`는 404 `ORDER_NOT_FOUND`다.
- **헤더**: `Authorization` 필수, `Idempotency-Key` 필수(스코프 `ORDER:9107`)
- **`version`**: 필수

요청

```json
{ "version": 1 }
```

응답 `200 OK`

```json
{
  "id": 9107,
  "status": "CONFIRMED",
  "version": 2,
  "settlement": {
    "id": 771,
    "state": "REQUESTED",
    "amount": 213000,
    "awaitingSellerAccount": false
  }
}
```

상태·version 선행조건

- `status ∈ {PAID, TICKET_SENT}`여야 한다. 그 외는 409 `ORDER_NOT_MUTABLE`이다.
- 해당 주문에 `OPEN` 분쟁이 있으면 409 `ORDER_DISPUTED`다. 분쟁은 자동확정과 정산을 중단한다.
- `version` 불일치는 409 `VERSION_CONFLICT`다.

부수 효과와 순서

1. 한 트랜잭션에서 `order CONFIRMED`(`version + 1`)와 `settlement REQUESTED`를 원자적으로 기록한다. `amount = order.total_amount`(상품금액 + 배송비, 수수료 0원)다(AP-ORDER-002).
2. 판매자에게 `verified_at`이 non-null인 계좌가 있으면 `settlement.linked_account_id`를 바인딩하고, 없으면 NULL로 두어 `REQUESTED`로 보류하며 `awaitingSellerAccount = true`로 응답한다. 보류된 정산은 판매자가 `POST /api/linked-accounts` + `/verify`를 마치는 즉시 내부 트리거로 이체된다.
3. 커밋 이후 §1.7의 마커 절차로 `financial_operation(SETTLEMENT, ACCOUNT_TRANSFER)`를 만들고 **DB 트랜잭션 밖에서** 플랫폼 정산 계좌 → 판매자 인증 계좌 이체를 한 번 실행한다. 이체 요약 텍스트에 `settlement.provider_request_id`를 기록해 유실 응답을 거래 내역으로 대사한다(AP-ORDER-004·AP-ORDER-008).
4. 이체 실패는 `order CONFIRMED`를 되돌리지 않는다.
5. 구매자·판매자 각각에게 알림을 저장하고 커밋 이후 SMS를 발송한다.

멱등 동작: 같은 키·같은 지문의 재요청은 원 응답을 재생하며 두 번째 `settlement`을 만들지 않는다(`ux_settlement_order`가 마지막 방어선). 같은 키·다른 지문은 409 `IDEMPOTENCY_KEY_REUSED`다.

오류: 403 `FORBIDDEN`(구매자가 아님), 404 `ORDER_NOT_FOUND`, 409 `ORDER_NOT_MUTABLE`, 409 `ORDER_DISPUTED`, 409 `VERSION_CONFLICT`, 409 `IDEMPOTENCY_KEY_REUSED`, 400 `VERSION_REQUIRED`, 400 `IDEMPOTENCY_KEY_REQUIRED`.

- **요구사항**: AP-ORDER-001, AP-ORDER-002, AP-ORDER-004, AP-ORDER-008, AP-NOTIFY-001

### POST /api/orders/{orderId}/cancel

판매자가 티켓 전송 전에 주문을 취소한다. **`refund`를 만드는 명령이므로 `version`과 `Idempotency-Key`를 모두 요구한다.**

- **액터**: `USER`(판매자)
- **소유 조건**: `listing.seller_id = :authUserId`. **구매자에게는 이 경로가 없다.** 구매자가 호출하면 소유 조건 불일치로 403 `FORBIDDEN`이다. 결제 후 단순 변심 취소는 기능 자체가 존재하지 않는다(AP-ORDER-001).
- **헤더**: `Authorization` 필수, `Idempotency-Key` 필수(스코프 `ORDER:9107`)
- **`version`**: 필수

요청

```json
{ "version": 0, "reason": "좌석 중복 판매로 이행이 불가합니다." }
```

`reason`은 1–500자 필수이며 구매자 알림 본문에 인용한다.

응답 `200 OK`

```json
{
  "id": 9107,
  "status": "REFUND_PENDING",
  "version": 1,
  "refund": {
    "id": 512,
    "state": "REQUESTED",
    "cause": "SELLER_CANCEL",
    "amount": 213000,
    "awaitingBuyerAccount": true
  }
}
```

상태·version 선행조건

- `status = 'PAID'`만 허용한다. `TICKET_SENT` 이후는 409 `ORDER_NOT_CANCELLABLE`이다(AP-ORDER-005).
- `version` 불일치는 409 `VERSION_CONFLICT`다.

부수 효과와 순서

1. 한 트랜잭션에서 `order REFUND_PENDING`(`version + 1`)과 `refund REQUESTED`(`cause = SELLER_CANCEL`, `amount = payment.total_amount`, 배송비 포함 전액)를 원자적으로 기록한다.
2. 구매자에게 인증 계좌가 있으면 `refund.linked_account_id`를 바인딩하고, 없으면 NULL로 두어 `REQUESTED`로 보류하고 `awaitingBuyerAccount = true`로 응답한다. **보류된 환불은 구매자가 `POST /api/linked-accounts` + `POST /api/linked-accounts/{linkedAccountId}/verify`로 계좌를 인증하는 즉시 내부 트리거가 이체한다**(AP-ORDER-007).
3. 커밋 이후 §1.7의 마커 절차로 `financial_operation(REFUND, ACCOUNT_TRANSFER)`를 만들고 플랫폼 정산 계좌 → 구매자 인증 계좌로 전액을 한 번 이체한다. **카드 거래 취소는 호출하지 않는다.**
4. 이체 성공 시 같은 트랜잭션에서 `refund SUCCEEDED` + `payment CANCELLED` + `order CANCELLED`를 기록한다(AP-ORDER-007).
5. 판매자 취소는 신뢰도 불이익 대상으로 기록한다. `trust_score` 계산은 리뷰·신뢰도 서비스의 책임이며 이 API는 어떤 벌금·보증금·추가 금전 공제도 하지 않는다.
6. 구매자 알림을 저장하고 커밋 이후 SMS를 발송한다. 계좌 미연결이면 계좌 연결 안내 알림을 함께 저장한다.

오류: 403 `FORBIDDEN`(판매자가 아님), 404 `ORDER_NOT_FOUND`, 409 `ORDER_NOT_CANCELLABLE`, 409 `VERSION_CONFLICT`, 409 `IDEMPOTENCY_KEY_REUSED`, 422 `VALIDATION_FAILED`(`reason` 누락), 400 `VERSION_REQUIRED`, 400 `IDEMPOTENCY_KEY_REQUIRED`.

- **요구사항**: AP-ORDER-005, AP-ORDER-007, AP-ORDER-008, AP-NOTIFY-001, AP-ORDER-001(구매자 변심 취소 부재)

### POST /api/orders/{orderId}/disputes

구매자가 자동확정 전에 분쟁을 제기한다.

- **액터**: `USER`(구매자)
- **소유 조건**: `order.buyer_id = :authUserId`. 그 외는 403 `FORBIDDEN`이고, 존재하지 않는 `orderId`는 404 `ORDER_NOT_FOUND`다.
- **헤더**: `Authorization` 필수. `Content-Type: multipart/form-data`. 외부 호출·정산·환불 생성이 없으므로 `Idempotency-Key`는 요구하지 않는다.
- **`version`**: 필수(주문 상태를 `DISPUTED`로 바꾼다)

요청(`multipart/form-data`)

| 파트 이름 | 반복 | 필수 | 검증 |
|---|---|---|---|
| `payload`(JSON) | 1회 | Y | 아래 스키마 |
| `evidence`(파일) | 최대 4회 | N | 이미지와 영상이 같은 파트 이름을 공유하고 서버가 **실제 MIME**으로 분류한다. 이미지 최대 3장·장당 5MB(`image/jpeg`·`image/png`), 영상 최대 1개·20MB·재생 30초(`video/mp4`) |

검증 순서와 위반 코드는 `docs/api/order-api.md` §5(분쟁 접수의 요청 모양·검증표)가 정본이며 여기서 다시 쓰지 않는다. 확장자가 아니라 실제 MIME으로 판정하고, 하나라도 걸리면 어떤 파일도 디스크에 쓰지 않는다.

```json
{
  "version": 0,
  "reason": "FALSE_ADJACENCY",
  "description": "같은 열이라고 안내받았으나 실제로는 통로를 사이에 둔 좌석이었습니다."
}
```

`reason`은 `TICKET_NOT_DELIVERED`, `TICKET_INFO_MISMATCH`, `FALSE_ADJACENCY`, `UNUSABLE_OR_DUPLICATE_TICKET`, `FALSE_FACE_VALUE`, `OTHER` 여섯 개 중 하나다. `description`은 1–1000자 필수다.

응답 `201 Created`

```json
{
  "id": 88,
  "orderId": 9107,
  "reason": "FALSE_ADJACENCY",
  "status": "OPEN",
  "resolution": null,
  "version": 0,
  "evidence": [
    { "id": 301, "originalName": "seat-a.jpg", "mimeType": "image/jpeg", "size": 1843200 },
    { "id": 302, "originalName": "seat-b.png", "mimeType": "image/png", "size": 2201044 },
    { "id": 304, "originalName": "entrance.mp4", "mimeType": "video/mp4", "size": 18874368 }
  ],
  "order": { "id": 9107, "status": "DISPUTED", "version": 1 },
  "createdAt": "2026-08-29T10:12:00+09:00"
}
```

파일 경로는 노출하지 않는다. 증빙 파일은 `GET /api/disputes/{disputeId}/evidence/{evidenceId}`로만 내려받으며, 그 엔드포인트는 `docs/api/order-api.md` §4가 정본이다.

상태·version 선행조건

- `order.status ∈ {PAID, TICKET_SENT, CONFIRMED}`여야 한다. 그 외(`DISPUTED`, `REFUND_PENDING`, `CANCELLED`, `REFUNDED`)는 409 `ORDER_NOT_MUTABLE`이다.

| 주문 상태 | 접수 가능 | 추가 조건 |
|---|---|---|
| `PAID`, `TICKET_SENT` | 가능 | 공연 시작 +24시간 전 |
| `CONFIRMED` | 조건부 가능 | 공연 시작 +24시간이 아직 지나지 않았고 **그리고** 그 주문의 `settlement` 외부 이체가 아직 실행되지 않았을 것 |
| `DISPUTED`, `REFUND_PENDING`, `CANCELLED`, `REFUNDED` | 불가 | — |

- `CONFIRMED`를 받는 여덟 번째 화살표는 `ESCROW-STATE-006`이 확정했고, 정산 이체를 공연 시작 +24시간까지 미루는 `ESCROW-STATE-009`가 그 창을 실제로 열어 준다. 정본 서술은 `docs/api/order-api.md` §6.3이다.
- 공연 시작 +24시간(`sessionStartsAt + 24h`)을 지났으면 상태와 무관하게 409 `AUTO_CONFIRM_PASSED`다. 없는 기능(404)이 아니라 시한이 지난 상태 충돌이다(AP-ORDER-003, `ESCROW-DISPUTE-005`).
- `CONFIRMED` 주문의 `settlement` 외부 이체가 이미 실행되었으면 409 `SETTLEMENT_ALREADY_TRANSFERRED`다. 판매자에게 나간 돈을 되찾을 수단이 없다.
- 같은 주문에 `OPEN` 분쟁이 있으면 409 `DISPUTE_ALREADY_OPEN`, `RESOLVED` 분쟁이 있으면 409 `DISPUTE_ALREADY_RESOLVED`다. 주문당 분쟁은 이력을 통틀어 하나이며 심사 결과를 뒤집는 경로를 만들지 않는다(`ESCROW-DISPUTE-004`).
- `version` 불일치는 409 `VERSION_CONFLICT`다.

동결된 연석 규칙 검증 (`reason = FALSE_ADJACENCY`)

- 대상 매물이 `seat_type = 'RESERVED'`이고 `quantity >= 2`여야 한다. `STANDING`은 연석에 참여하지 않으므로 422 `ADJACENCY_NOT_APPLICABLE`이다.
- 매물의 `seller_attested_adjacent = true`여야 한다. 판매자가 보증하지 않은 매물에는 허위 연석 분쟁이 성립하지 않으므로 422 `ADJACENCY_NOT_ATTESTED`다.
- 검증은 같은 회차·층·구역·열 여부와 좌석번호 존재·중복 없음까지다. **좌석번호의 산술적 연속성은 검사하지 않으며, 번호가 연속이 아니라는 사실만으로 허위 연석을 추론하지 않는다.** 판매자 표기를 신뢰하는 동결 규칙이며 관리자 판정도 같은 원칙을 따른다.

부수 효과

1. 한 트랜잭션에서 `dispute`(`status = OPEN`, `version = 0`), `dispute_evidence` 행들, `order DISPUTED`(`version + 1`)를 기록한다.
2. **자동확정 스케줄러와 정산을 중단한다.** `DISPUTED` 주문은 자동확정 후보에서 제외되고 `settlement`을 만들지 않는다(AP-ORDER-003). `CONFIRMED`에서 접수된 경우 이미 만들어진 `settlement` 행은 삭제하지 않고 이체만 보류한다(`ESCROW-STATE-006`).
3. 구매자·판매자·관리자 알림을 저장하고 커밋 이후 SMS를 발송한다.
4. 외부 호출 0회.

오류: 403 `FORBIDDEN`(구매자가 아님), 404 `ORDER_NOT_FOUND`, 409 `ORDER_NOT_MUTABLE`, 409 `AUTO_CONFIRM_PASSED`, 409 `DISPUTE_ALREADY_OPEN`, 409 `DISPUTE_ALREADY_RESOLVED`, 409 `SETTLEMENT_ALREADY_TRANSFERRED`, 409 `VERSION_CONFLICT`, 422 `ADJACENCY_NOT_APPLICABLE`, 422 `ADJACENCY_NOT_ATTESTED`, 422 `EVIDENCE_TOO_MANY`, 422 `EVIDENCE_TOO_LARGE`, 422 `EVIDENCE_TYPE_NOT_ALLOWED`, 422 `VIDEO_TOO_MANY`, 422 `VIDEO_TOO_LONG`, 422 `VALIDATION_FAILED`, 400 `VERSION_REQUIRED`.

- **요구사항**: AP-ORDER-006, AP-ORDER-003, AP-MATCH-005(연석 규칙), AP-NOTIFY-001, `ESCROW-STATE-006`·`ESCROW-STATE-009`·`ESCROW-DISPUTE-003`·`ESCROW-DISPUTE-004`(허용 상태 확장·영상 증빙)

---

## 5. 관리자 API

`ADMIN` 역할만 접근한다. `USER` 토큰의 호출은 `403 FORBIDDEN`이다(역할 불일치). 이 절의 404는 `ADMIN`에게도 존재하지 않는 식별자에만 쓴다.

관리자 대사는 **정상 성공 전이 또는 정상 실패 전이로만** `REVIEW_REQUIRED`를 해소한다. 관리자 전용 상태를 새로 만들지 않고, 어떤 대사도 새 승인·새 이체를 발행하지 않는다(AP-REC-001·AP-ORDER-008). 대사 근거 조회는 `HISTORY_LOOKUP` 자식 작업으로만 수행한다.

모든 대사 명령은 `Idempotency-Key`와 §1.6의 **소유 versioned 리소스 `version`** 을 함께 요구한다.

### GET /api/admin/payments/review-required

관리자 확인이 필요한 결제 목록을 조회한다.

- **액터**: `ADMIN`
- **소유 조건**: 없음(관리자 전역 조회)
- **쿼리**: `cursor`, `limit`(기본 20, 최대 100)
- **정렬**: `updated_at ASC, id ASC`(오래 기다린 건 먼저)

응답 `200 OK`

```json
{
  "items": [
    {
      "paymentId": 33012,
      "state": "UNDER_REVIEW",
      "path": "AUTOMATIC",
      "buyerId": 4021,
      "listingId": 5120,
      "listingStatus": "PAYMENT_PENDING",
      "listingVersion": 3,
      "agentId": 4835,
      "agentStatus": "PAYMENT_PENDING",
      "unitPrice": 105000,
      "quantity": 2,
      "shippingFee": 0,
      "totalAmount": 210000,
      "operationRef": 9041,
      "operationType": "CARD_AUTHORIZE",
      "operationStatus": "UNKNOWN",
      "operationCreatedAt": "2026-08-26T16:42:09+09:00",
      "operationUpdatedAt": "2026-08-26T16:44:11+09:00",
      "lookupChildCount": 5
    }
  ],
  "nextCursor": null,
  "hasNext": false
}
```

- `path`는 `AUTOMATIC`(정기결제 즉시 결제) 또는 `MANUAL`(일반 카드 결제)이며 `payment.agent_id`·`payment_method_id`의 파생값이다.
- `listingVersion`은 대사 명령에 그대로 넣는 값이다(§1.6).
- `operationRef`는 `financial_operation.id`다. 기관거래고유번호·내부 요청 ID·제공자 거래 식별자·정기결제 식별자는 **관리자 응답에도 넣지 않는다**(ERD의 `비노출`). 관리자 콘솔은 이 참조로 서버 측 이력을 연다.
- `lookupChildCount`는 이 작업에 매달린 `HISTORY_LOOKUP` 자식 수다. `path = AUTOMATIC`이면 5·15·30·60·120초 조회가 모두 수행되었음을 보여주는 5이고, **`path = MANUAL`이면 언제나 0**이다(§4.3 — 카드 원문·CVC가 없어 서버 측 조회가 불가능하므로 폴링 없이 `REVIEW_REQUIRED`로 올라온다. 관리자는 out-of-band 증빙으로 판단한다).

조회 전용이므로 상태 변경과 제공자 호출이 없다. 오류: 401, 403 `FORBIDDEN`, 400 `MALFORMED_REQUEST`, 422 `VALIDATION_FAILED`.

- **요구사항**: AP-PAY-007, AP-REC-001

### POST /api/admin/payments/{paymentId}/reconcile

`REVIEW_REQUIRED` 결제를 성공 또는 실패로 확정한다.

- **액터**: `ADMIN`
- **소유 조건**: 없음
- **헤더**: `Authorization` 필수, `Idempotency-Key` 필수(스코프 `PAYMENT:33012`)
- **`version`**: `listingVersion` 필수(§1.6 — 이 대사로 `listing`이 `SOLD` 또는 `AVAILABLE`로 전이한다)

요청

```json
{
  "listingVersion": 3,
  "outcome": "SUCCEEDED",
  "note": "정기결제 이력 조회에서 (구독, 결제일, 금액) 건수 증가를 확인했습니다."
}
```

`outcome`은 `SUCCEEDED` 또는 `FAILED`뿐이다. 그 외 값은 422 `VALIDATION_FAILED`다. `note`는 1–500자 필수이며 감사 기록이다.

응답 `200 OK` — `outcome = SUCCEEDED`

```json
{
  "paymentId": 33012,
  "state": "PAID",
  "orderId": 9107,
  "listing": { "id": 5120, "status": "SOLD", "version": 4 },
  "agent": { "id": 4835, "status": "DONE", "version": 1 }
}
```

응답 `200 OK` — `outcome = FAILED`

```json
{
  "paymentId": 33012,
  "state": "FAILED",
  "orderId": null,
  "listing": { "id": 5120, "status": "AVAILABLE", "version": 4 },
  "agent": { "id": 4835, "status": "PAYMENT_FAILED", "version": 1 }
}
```

상태·version 선행조건

- `payment.status = 'REVIEW_REQUIRED'`여야 한다. 그 외는 409 `PAYMENT_NOT_REVIEWABLE`이다.
- `listingVersion` 불일치는 409 `VERSION_CONFLICT`다.

부수 효과

- `SUCCEEDED`: 한 트랜잭션에서 `payment SUCCEEDED` + `order PAID` + `listing SOLD` + (자동구매면) `agent DONE`을 기록한다. AP-PAY-003과 동일한 결과다. 수동·제안 결제(`agent_id = NULL`)는 에이전트 전이가 없다.
- `FAILED`: 한 트랜잭션에서 `payment FAILED` + `listing AVAILABLE` + (자동구매면) `agent PAYMENT_FAILED`를 기록한다. AP-PAY-004와 동일한 결과이며, 커밋 이후 그 매물에 대해 다음 후보 매칭을 실행한다.
- 소유 `financial_operation`을 `REVIEW_REQUIRED → SUCCEEDED|FAILED`로 함께 확정한다.
- **새 승인 호출은 없다.** 근거 조회가 필요하면 원 작업을 부모로 하는 `HISTORY_LOOKUP` 자식 작업만 만든다. 단 이 조회는 **자동구매 경로(`agent_id` non-null)의 근거 조회만 가능**하다. 수동·제안 결제는 §4.3에 따라 서버 측 조회 API가 없으므로(카드 원문·CVC 미보관) `HISTORY_LOOKUP` 자식을 만들지 않고, 관리자가 out-of-band 증빙으로 판단한다.
- 구매자 알림을 저장하고 커밋 이후 SMS를 발송한다(AP-NOTIFY-003 — 제공자 비밀값 없이 상태와 다음 행동만).

멱등 동작: 같은 키·같은 지문은 원 응답 재생, 다른 지문은 409 `IDEMPOTENCY_KEY_REUSED`다.

오류: 403 `FORBIDDEN`, 404 `PAYMENT_NOT_FOUND`, 409 `PAYMENT_NOT_REVIEWABLE`, 409 `VERSION_CONFLICT`, 409 `IDEMPOTENCY_KEY_REUSED`, 422 `VALIDATION_FAILED`, 400 `VERSION_REQUIRED`, 400 `IDEMPOTENCY_KEY_REQUIRED`.

- **요구사항**: AP-REC-001, AP-PAY-003, AP-PAY-004, AP-PAY-007, AP-NOTIFY-003

### POST /api/admin/disputes/{disputeId}/resolve

관리자가 분쟁을 판정한다. `BUYER_WON`은 `refund`를, `SELLER_WON`은 `settlement`을 만든다.

- **액터**: `ADMIN`
- **소유 조건**: 없음
- **헤더**: `Authorization` 필수, `Idempotency-Key` 필수(스코프 `DISPUTE:88`)
- **`version`**: `dispute.version`과 `orderVersion`을 모두 요구한다. 분쟁과 주문 두 행이 함께 전이하기 때문이다.

요청

```json
{
  "version": 0,
  "orderVersion": 1,
  "resolution": "BUYER_WON",
  "note": "좌석 배치도와 증빙 사진으로 통로 사이 좌석임을 확인했습니다."
}
```

`resolution`은 `BUYER_WON` 또는 `SELLER_WON`뿐이다. 부분환불·분쟁 상담 같은 제3의 판정은 존재하지 않는다.

응답 `200 OK` — `BUYER_WON` (사유가 `FALSE_ADJACENCY`이고 판매자의 두 번째 확정 위반)

```json
{
  "disputeId": 88,
  "status": "RESOLVED",
  "resolution": "BUYER_WON",
  "version": 1,
  "resolvedAt": "2026-08-29T14:20:00+09:00",
  "order": { "id": 9107, "status": "REFUND_PENDING", "version": 2 },
  "refund": {
    "id": 514,
    "state": "REQUESTED",
    "cause": "DISPUTE_BUYER_WON",
    "amount": 213000,
    "awaitingBuyerAccount": false
  },
  "sanction": {
    "violationId": 27,
    "type": "FALSE_ADJACENCY",
    "sequenceNo": 2,
    "sellerStatus": "TEMPORARILY_SUSPENDED",
    "sellSuspendedUntil": "2026-09-28T14:20:00+09:00",
    "suspendedListingCount": 4
  }
}
```

응답 `200 OK` — `SELLER_WON`

```json
{
  "disputeId": 88,
  "status": "RESOLVED",
  "resolution": "SELLER_WON",
  "version": 1,
  "resolvedAt": "2026-08-29T14:31:00+09:00",
  "order": { "id": 9107, "status": "CONFIRMED", "version": 2 },
  "settlement": { "id": 774, "state": "REQUESTED", "amount": 213000, "awaitingSellerAccount": false },
  "sanction": null
}
```

상태·version 선행조건

- `dispute.status = 'OPEN'`여야 한다. `RESOLVED`는 409 `DISPUTE_NOT_OPEN`이다.
- `order.status = 'DISPUTED'`여야 한다. 아니면 409 `ORDER_NOT_MUTABLE`이다.
- `version` 또는 `orderVersion` 불일치는 409 `VERSION_CONFLICT`다.

부수 효과 — `BUYER_WON`

1. 한 트랜잭션에서 `dispute RESOLVED`(`resolution`, `resolved_by`, `resolved_at`, `version + 1`), `order REFUND_PENDING`(`version + 1`), `refund REQUESTED`(`cause = DISPUTE_BUYER_WON`, `amount = order.total_amount`)를 기록한다. 상품금액과 배송비 전액이며 판매자에게 정산하지 않는다.
2. `reason = FALSE_ADJACENCY`인 경우에만 제재를 같은 트랜잭션에 기록한다.
   - `seller_violation`을 `sequence_no = 기존 확정 횟수 + 1`로 삽입한다(`ux_seller_violation_dispute`가 한 분쟁의 이중 제재를 막는다).
   - 1회는 7일, 2회는 30일 `TEMPORARILY_SUSPENDED`(`sell_suspended_until` 기록), 3회 이상은 `PERMANENTLY_SUSPENDED`(`sell_suspended_until` NULL)다.
   - 판매자의 **`AVAILABLE` 매물 전부**를 `SUSPENDED_BY_POLICY`로 바꾼다. 이 매물은 에이전트 매칭에서 제외된다.
   - **진행 중 주문과 이미 예약된 가격제안은 취소하지 않는다.** `PAYMENT_PENDING`·`RESERVED`·`SOLD` 매물도 건드리지 않는다.
   - **벌금·보증금·잔액 차감·추가 금전 공제는 없고 `trust_score`도 직접 차감하지 않는다.**
   - 임시 정지가 끝나면 매물은 자동 재판매되지 않는다. 판매자가 판매자 소유 매물 변경 계약(자동구매 엔드포인트 집합 밖)으로 **직접, 항상 수동으로** 재활성화한다.
3. 다른 사유(`TICKET_NOT_DELIVERED` 등)의 `BUYER_WON`은 환불만 만들고 제재를 기록하지 않는다(`sanction: null`). 판매자 위반 유형은 `FALSE_ADJACENCY` 하나뿐이다.
4. 커밋 이후 §1.7의 마커 절차로 `financial_operation(REFUND, ACCOUNT_TRANSFER)`를 만들고 플랫폼 정산 계좌 → 구매자 인증 계좌로 전액을 한 번 이체한다. 카드 거래 취소는 호출하지 않는다. 구매자 인증 계좌가 없으면 `REQUESTED`로 보류하고 계좌 연결을 안내한다.
5. 이체 성공 시 같은 트랜잭션에서 `refund SUCCEEDED` + `payment CANCELLED` + `order REFUNDED`를 기록한다(AP-ORDER-007).

부수 효과 — `SELLER_WON`

1. 한 트랜잭션에서 `dispute RESOLVED`, `order CONFIRMED`(`version + 1`), `settlement REQUESTED`(전액)를 기록한다.
2. 커밋 이후 정산 이체를 §1.7 절차로 한 번 실행한다. 제재는 기록하지 않는다.

두 경우 모두 구매자와 판매자에게 각각 알림을 저장하고 커밋 이후 SMS를 발송한다.

**연석 판정의 금지 사항**: 좌석번호가 연속이 아니라는 사실만으로 허위 연석을 인정하지 않는다. 판정 근거는 같은 회차·층·구역·열 표기, 증빙, 채팅 기록이며 번호의 산술적 연속성은 근거가 아니다.

오류: 403 `FORBIDDEN`, 404 `DISPUTE_NOT_FOUND`, 409 `DISPUTE_NOT_OPEN`, 409 `ORDER_NOT_MUTABLE`, 409 `VERSION_CONFLICT`, 409 `IDEMPOTENCY_KEY_REUSED`, 422 `VALIDATION_FAILED`(`resolution`·`note`), 400 `VERSION_REQUIRED`, 400 `IDEMPOTENCY_KEY_REQUIRED`.

- **요구사항**: AP-ORDER-006, AP-ORDER-007, AP-ORDER-008, AP-MATCH-005, AP-NOTIFY-001

### POST /api/admin/settlements/{settlementId}/reconcile

`REVIEW_REQUIRED` 정산을 성공 또는 실패로 확정한다.

- **액터**: `ADMIN`
- **소유 조건**: 없음
- **헤더**: `Authorization` 필수, `Idempotency-Key` 필수(스코프 `SETTLEMENT:771`)
- **`version`**: `orderVersion` 필수(§1.6 — 소유 `order`의 `version`)

요청

```json
{
  "orderVersion": 2,
  "outcome": "SUCCEEDED",
  "note": "플랫폼 계좌 거래 내역에서 내부 요청 ID 요약으로 원거래를 확인했습니다."
}
```

응답 `200 OK`

```json
{
  "settlementId": 771,
  "state": "SUCCEEDED",
  "amount": 213000,
  "order": { "id": 9107, "status": "CONFIRMED", "version": 2 },
  "completedAt": "2026-08-30T09:10:00+09:00"
}
```

상태·version 선행조건

- `settlement.status = 'REVIEW_REQUIRED'`여야 한다. 그 외는 409 `SETTLEMENT_NOT_REVIEWABLE`이다.
- `orderVersion` 불일치는 409 `VERSION_CONFLICT`다.

부수 효과

- `SUCCEEDED`: `settlement SUCCEEDED`와 소유 `financial_operation` `SUCCEEDED`를 기록한다. `order`는 `CONFIRMED`에 머무르며 상태가 바뀌지 않는다(`version`은 증가하지 않는다 — 대사 대상은 `settlement`이고 `orderVersion`은 낙관적 잠금 값이다).
- `FAILED`: `settlement FAILED`를 기록한다. `order CONFIRMED`는 되돌리지 않는다(AP-ORDER-004). 재시도는 이 엔드포인트가 아니라 **새 `PREPARED` `ACCOUNT_TRANSFER`**(원 작업을 부모로 참조, 새 기관거래고유번호)로만 수행하며, 그 트리거는 실패 원인에 따라 둘이다(§6.2). 상대 계좌측 원인이면 판매자에게 계좌 수정 안내 알림을 보내고 계좌 재연결이 재시도를 촉발한다. 플랫폼측 원인(`A1014`·`A1016`·`A1017`)이면 판매자가 할 일이 없으므로 정산·환불 복구 서비스가 `ix_settlement_recovery` 스캔과 지수 백오프로 **최대 5회** 자동 재시도하고, 연속 5회 실패로 한도에 도달하면 `settlement REVIEW_REQUIRED`로 에스컬레이션해 이 엔드포인트의 대사 대상이 된다(ERD §5.5). 원래의 실패 작업은 어떤 경우에도 재전송하지 않는다.
- **이 명령은 어떤 경우에도 새 이체를 발행하지 않는다.** 근거 조회는 `HISTORY_LOOKUP` 자식 작업이다.
- 판매자 알림을 저장하고 커밋 이후 SMS를 발송한다.

오류: 403 `FORBIDDEN`, 404 `SETTLEMENT_NOT_FOUND`, 409 `SETTLEMENT_NOT_REVIEWABLE`, 409 `VERSION_CONFLICT`, 409 `IDEMPOTENCY_KEY_REUSED`, 422 `VALIDATION_FAILED`, 400 `VERSION_REQUIRED`, 400 `IDEMPOTENCY_KEY_REQUIRED`.

- **요구사항**: AP-REC-001, AP-ORDER-004, AP-ORDER-008

### POST /api/admin/refunds/{refundId}/reconcile

`REVIEW_REQUIRED` 환불을 성공 또는 실패로 확정한다.

- **액터**: `ADMIN`
- **소유 조건**: 없음
- **헤더**: `Authorization` 필수, `Idempotency-Key` 필수(스코프 `REFUND:512`)
- **`version`**: `order_id`가 non-null이면 `orderVersion` 필수, `cause = APPROVAL_COMPENSATION`(주문 없음)이면 `listingVersion` 필수(§1.6). `listingVersion`은 `GET /api/payments/{paymentId}`의 관리자 응답 또는 `GET /api/admin/payments/review-required` 목록에서 읽는다.

요청 — 주문이 있는 환불

```json
{
  "orderVersion": 1,
  "outcome": "SUCCEEDED",
  "note": "구매자 계좌 입금 레그를 거래 내역에서 확인했습니다."
}
```

요청 — 승인 보상 환불(주문 없음)

```json
{
  "listingVersion": 3,
  "outcome": "SUCCEEDED",
  "note": "보상 이체 입금 레그를 거래 내역에서 확인했습니다."
}
```

응답 `200 OK` — 판매자 취소 원인

```json
{
  "refundId": 512,
  "state": "SUCCEEDED",
  "cause": "SELLER_CANCEL",
  "amount": 213000,
  "payment": { "id": 33020, "state": "OFFSET_BY_REFUND" },
  "order": { "id": 9107, "status": "CANCELLED", "version": 2 },
  "listing": null,
  "completedAt": "2026-08-30T09:22:00+09:00"
}
```

응답 `200 OK` — 승인 보상 환불

```json
{
  "refundId": 520,
  "state": "SUCCEEDED",
  "cause": "APPROVAL_COMPENSATION",
  "amount": 210000,
  "payment": { "id": 33031, "state": "OFFSET_BY_REFUND" },
  "order": null,
  "listing": { "id": 5140, "status": "AVAILABLE", "version": 4 },
  "completedAt": "2026-08-30T09:25:00+09:00"
}
```

상태·version 선행조건

- `refund.status = 'REVIEW_REQUIRED'`여야 한다. 그 외는 409 `REFUND_NOT_REVIEWABLE`이다.
- 요구된 `version` 불일치는 409 `VERSION_CONFLICT`다. `order_id`가 non-null인데 `listingVersion`만 보내면 400 `VERSION_REQUIRED`다.

부수 효과 — `outcome = SUCCEEDED` (한 트랜잭션)

| `refund.cause` | 결과 |
|---|---|
| `SELLER_CANCEL` | `refund SUCCEEDED` + `payment CANCELLED` + `order CANCELLED` |
| `DISPUTE_BUYER_WON` | `refund SUCCEEDED` + `payment CANCELLED` + `order REFUNDED` |
| `APPROVAL_COMPENSATION` | `refund SUCCEEDED` + `payment CANCELLED` + `listing AVAILABLE`(주문 없음) |

`payment = CANCELLED`는 **환불 완료로 결제가 상쇄되었음**을 뜻하며 카드 거래 취소가 아니다.

부수 효과 — `outcome = FAILED`: `refund FAILED`를 기록하고 주문은 `REFUND_PENDING`에 머문다. 재시도는 새 `PREPARED` `ACCOUNT_TRANSFER`(원 작업을 부모로, 새 기관거래고유번호)로만 수행하며 원 실패 작업은 재전송하지 않는다. 트리거는 실패 원인에 따라 둘이다(§6.2) — 상대 계좌측 원인이면 구매자의 계좌 재연결이, 플랫폼측 원인(`A1014`·`A1016`·`A1017`)이면 정산·환불 복구 서비스의 `ix_refund_recovery` 스캔과 지수 백오프 재시도(**최대 5회**)가 촉발한다. 연속 5회 실패로 한도에 도달하면 `refund REVIEW_REQUIRED`로 에스컬레이션해 이 엔드포인트의 대사 대상이 된다(ERD §5.6).

**이 명령은 어떤 경우에도 새 이체나 카드 취소를 발행하지 않는다.** 소유 `financial_operation`을 함께 확정하고, 구매자 알림을 저장한 뒤 커밋 이후 SMS를 발송한다.

오류: 403 `FORBIDDEN`, 404 `REFUND_NOT_FOUND`, 409 `REFUND_NOT_REVIEWABLE`, 409 `VERSION_CONFLICT`, 409 `IDEMPOTENCY_KEY_REUSED`, 422 `VALIDATION_FAILED`, 400 `VERSION_REQUIRED`, 400 `IDEMPOTENCY_KEY_REQUIRED`.

- **요구사항**: AP-REC-001, AP-ORDER-007, AP-ORDER-008, AP-PAY-008

---

## 6. 추적성

### 6.1 엔드포인트 → 요구사항

| # | 엔드포인트 | 액터 | 구현 요구사항 |
|---|---|---|---|
| 1 | `POST /api/payment-methods/automatic` | USER | AP-REG-008, AP-NOTIFY-001, AP-NOTIFY-003 |
| 2 | `GET /api/payment-methods` | USER | AP-REG-001, AP-REG-008 |
| 3 | `PATCH /api/payment-methods/{paymentMethodId}` | USER | AP-REG-008, AP-PAY-002 |
| 4 | `DELETE /api/payment-methods/{paymentMethodId}` | USER | AP-REG-005, AP-REG-008, AP-NOTIFY-001 |
| 5 | `POST /api/linked-accounts` | USER | AP-REG-008, AP-PAY-008, AP-ORDER-004, AP-ORDER-007 |
| 6 | `POST /api/linked-accounts/{linkedAccountId}/verify` | USER | AP-REG-008, AP-PAY-008, AP-NOTIFY-001, AP-ORDER-004, AP-ORDER-007 |
| 7 | `POST /api/automatic-purchases` | USER | AP-REG-001, AP-REG-002, AP-REG-003, AP-MATCH-001, AP-MATCH-003, AP-MATCH-005, AP-MATCH-006, AP-MATCH-007, AP-PAY-009 |
| 8 | `GET /api/automatic-purchases` | USER | AP-REG-005, AP-NOTIFY-003 |
| 9 | `GET /api/automatic-purchases/{agentId}` | USER | AP-REG-005, AP-PAY-005, AP-PAY-007, AP-NOTIFY-003 |
| 10 | `PATCH /api/automatic-purchases/{agentId}` | USER | AP-REG-003, AP-REG-004, AP-REG-005, AP-MATCH-001, AP-MATCH-003, AP-MATCH-006 |
| 11 | `POST /api/automatic-purchases/{agentId}/extend` | USER | AP-REG-003, AP-REG-004, AP-REG-005, AP-REG-006, AP-MATCH-001, AP-MATCH-003 |
| 12 | `DELETE /api/automatic-purchases/{agentId}` | USER | AP-REG-005, AP-REG-006 |
| 13 | `POST /api/automatic-purchases/{agentId}/recreate` | USER | AP-REG-001, AP-REG-002, AP-REG-003, AP-REG-006, AP-REG-007, AP-MATCH-001, AP-MATCH-003, AP-PAY-004, AP-PAY-009 |
| 14 | `POST /api/listings/{listingId}/purchase` | USER | AP-MATCH-007, AP-MATCH-008, AP-PAY-001, AP-PAY-003, AP-PAY-004, AP-PAY-005, AP-PAY-009, AP-PAY-010, AP-ORDER-001 |
| 15 | `POST /api/price-offers/{priceOfferId}/purchase` | USER | AP-MATCH-001, AP-MATCH-008, AP-PAY-001, AP-PAY-005, AP-PAY-009, AP-PAY-010, AP-ORDER-001 |
| 16 | `GET /api/orders/{orderId}` | USER·ADMIN | AP-PAY-003, AP-NOTIFY-003, AP-ORDER-001, AP-ORDER-003 |
| 17 | `GET /api/payments/{paymentId}` | USER·ADMIN | AP-PAY-005, AP-PAY-007, AP-NOTIFY-003, AP-ORDER-007 |
| 18 | `GET /api/admin/payments/review-required` | ADMIN | AP-PAY-007, AP-REC-001 |
| 19 | `POST /api/admin/payments/{paymentId}/reconcile` | ADMIN | AP-PAY-003, AP-PAY-004, AP-PAY-007, AP-REC-001, AP-NOTIFY-003 |
| 20 | `POST /api/orders/{orderId}/ticket-sent` | USER(판매자) | AP-NOTIFY-001, AP-ORDER-001, AP-ORDER-003 |
| 21 | `POST /api/orders/{orderId}/confirm` | USER(구매자) | AP-NOTIFY-001, AP-ORDER-001, AP-ORDER-002, AP-ORDER-004, AP-ORDER-008 |
| 22 | `POST /api/orders/{orderId}/cancel` | USER(판매자) | AP-NOTIFY-001, AP-ORDER-001, AP-ORDER-005, AP-ORDER-007, AP-ORDER-008 |
| 23 | `POST /api/orders/{orderId}/disputes` | USER(구매자) | AP-MATCH-005, AP-NOTIFY-001, AP-ORDER-003, AP-ORDER-006 |
| 24 | `POST /api/admin/disputes/{disputeId}/resolve` | ADMIN | AP-MATCH-005, AP-NOTIFY-001, AP-ORDER-006, AP-ORDER-007, AP-ORDER-008 |
| 25 | `POST /api/admin/settlements/{settlementId}/reconcile` | ADMIN | AP-REC-001, AP-ORDER-004, AP-ORDER-008 |
| 26 | `POST /api/admin/refunds/{refundId}/reconcile` | ADMIN | AP-PAY-008, AP-REC-001, AP-ORDER-007, AP-ORDER-008 |

### 6.2 내부 트리거(엔드포인트 없음)

아래 동작에는 HTTP 경로가 없다. 실행 주체는 서버 코드 한 군데이며 에이전트마다 스레드·큐를 두지 않는다.

| 내부 트리거 | 실행 시점 | 하는 일 | 요구사항 |
|---|---|---|---|
| 더치 틱 | 1분 고정 지연 스케줄러(최근 70초 하락 경계 통과분) | 하락한 `AVAILABLE` 더치 매물마다 건별 트랜잭션으로 매칭 실행. 단가는 체결 시각 계산값 | AP-MATCH-001, AP-MATCH-009 |
| AVAILABLE 매물 복구 스캔 | 주기 스캔 | 이벤트 유실·서버 중단 구간의 매물을 `listing.created_at, listing.id` 순으로 재검사하고 매물별 멱등 매칭 실행 | AP-MATCH-001, AP-MATCH-003 |
| 예약 만료 처리 | `ix_listing_reservation` 스캔 | `reserved_until` 경과 예약을 `EXPIRED`로 만들고 매물을 `AVAILABLE`로 복귀시킨 뒤 매칭 재실행 | AP-MATCH-001 |
| 에이전트 만료 | `ix_agent_expiry` 스캔 | `min(expires_at, 공연 마지막 회차 시작시각)` 경과한 **`ACTIVE`만** `EXPIRED`로 전이. `PAYMENT_PENDING`은 건드리지 않는다 | AP-REC-003 |
| 결제 이력 조회 대사(**자동구매 전용**) | `unknown_since`로부터 5·15·30·60·120초 | 원 `CARD_AUTHORIZE`를 부모로 하는 `HISTORY_LOOKUP` 자식 작업으로 `inquireSubscriptionHistory`의 (구독, 결제일, 금액, 사전 건수)를 비교해 확정. 120초까지 판별 불가면 `payment`만 `REVIEW_REQUIRED`. **수동·제안 결제는 이 스케줄러의 대상이 아니다**(§4.3 — 카드 원문·CVC 부재로 조회 불가, `UNKNOWN` 즉시 `REVIEW_REQUIRED`) | AP-PAY-005, AP-PAY-006, AP-PAY-007 |
| 서버 재시작 복구 | 부팅 후 | 마커 없는 `REQUESTED`는 마커 생성 후 승인 1회, 마커 있는 건은 조회만. 중복 결제 0건 | AP-REC-002 |
| 승인 후 확정 실패 복구 | 확정 실패 감지 시 | 주문 완성을 먼저 재시도하고, 끝내 불가하면 `refund(order_id NULL, cause = APPROVAL_COMPENSATION)`로 보상 이체 후 매물 재공개 | AP-PAY-008 |
| 자동 구매확정 | `ix_order_autoconfirm` 스캔, `session.starts_at + 24h` | `PAID`·`TICKET_SENT`를 `CONFIRMED`로 전이하고 같은 트랜잭션에서 `settlement REQUESTED` 생성. `DISPUTED`는 제외 | AP-ORDER-003, AP-ORDER-002 |
| 정산 이체 실행·복구 | **공연 시작 +24시간이 지난 뒤**(`ESCROW-STATE-009`), 그리고 `ix_settlement_recovery` 스캔 | 정산 생성 커밋만으로 이체하지 않는다. 공연 시작 +24시간이 지났고 그 주문에 `OPEN` 분쟁이 없을 때에만 집어 간다 — 그 시각 전까지는 `CONFIRMED` 주문도 분쟁을 받을 수 있기 때문이다(`ESCROW-STATE-006`). 조건을 만족하면 마커 커밋 후 DB 트랜잭션 밖에서 이체 1회. `UNKNOWN`은 거래 내역 요약 조회로만 대사하고 두 번째 이체를 발행하지 않으며 판별 불가 시 `REVIEW_REQUIRED` | AP-ORDER-004, AP-ORDER-008 |
| 환불 이체 실행·복구 | 환불 생성 커밋 이후, 그리고 `ix_refund_recovery` 스캔 | 동일 규칙. 카드 취소는 호출하지 않는다 | AP-ORDER-007, AP-ORDER-008 |
| 보류 이체 해소 | 계좌 인증 완료 커밋 이후 | `linked_account_id`가 NULL로 보류된 `settlement`·`refund`에 계좌를 바인딩하고 이체 실행 | AP-ORDER-007, AP-ORDER-004 |
| 실패 이체 재시도(상대 계좌측 원인) | 계좌 수정·재연결 이후 | 원 실패 작업을 부모로 하는 **새 `PREPARED` `ACCOUNT_TRANSFER`** 와 새 기관거래고유번호로만 재시도. 원 작업 재전송 0회 | AP-ORDER-008 |
| 실패 이체 재시도(플랫폼측 원인) | `ix_settlement_recovery`·`ix_refund_recovery`로 `FAILED` 스캔, 지수 백오프 | `A1014` 잔액 부족·`A1016`/`A1017` 한도 초과처럼 **상대방 개입이 필요 없는 실패**를 정산·환불 복구 서비스가 자동 재시도한다. 방식은 위와 같다 — 새 `PREPARED` `ACCOUNT_TRANSFER`(부모 = 실패한 원 작업), 새 기관거래고유번호. **최대 5회이며 연속 5회 실패로 한도에 도달하면 `settlement`/`refund`를 `REVIEW_REQUIRED`로 에스컬레이션**해 관리자 대사 경로(25·26)로 넘긴다. 무한 재시도를 두지 않기 위한 상한이다 | AP-ORDER-008, AP-ORDER-004, AP-ORDER-007 |
| 지연 승인 재개 | 주기 스캔 | 직렬화 불변식(AP-PAY-002) 때문에 승인을 미룬 결제를 재개한다. 대상은 `payment.status = 'REQUESTED' AND provider_request_started_at IS NULL`(`ix_payment_recovery`)이며, 같은 결제수단에 `REQUESTED`/`UNKNOWN` 선행 결제가 없어진 건부터 마커를 만들고 승인을 1회 발행한다. 이 트리거가 없으면 지연된 승인은 서버 재시작 전까지 스스로 깨어나지 못한다 | AP-PAY-002, AP-REC-002 |
| 지연 해지 마무리 | `PAYMENT_PENDING` 결제 확정 직후, `ix_payment_method_revocation` 스캔 | `revocation_requested_at`이 남은 결제수단의 `SUBSCRIPTION_CANCEL`을 수행해 `REVOKED`로 확정 | AP-REG-008 |
| 판매 정지 만료 | `ix_user_suspension` 스캔 | `sell_suspended_until` 경과 시 `seller_status`를 `ACTIVE`로, `sell_suspended_until`을 NULL로 되돌린다. **매물은 자동 재활성화하지 않는다** | AP-ORDER-006 |
| 커밋 이후 알림 | 모든 결과 트랜잭션의 `afterCommit` | 웹 알림은 트랜잭션 안에 저장, SMS는 커밋 이후 발송. SMS 실패는 롤백·상태 변경을 유발하지 않는다 | AP-NOTIFY-001, AP-NOTIFY-002, AP-NOTIFY-003 |
| 멱등 레코드 정리 | `ix_idempotency_created` 스캔 | 보관 기간 경과분 삭제. `payment.idempotency_key`는 FK 없는 논리 참조이므로 정리를 막지 않는다 | AP-PAY-009 |

### 6.3 요구사항 → 트리거 (45개 전수)

두 열은 서로 다른 것을 뜻하며 한쪽에서 다른 쪽을 추론하지 않는다.

- `사용자 엔드포인트`가 `—`인 행은 HTTP 경로가 **하나도 없는** 요구사항이다.
- `구분`은 그 요구사항을 **성립시키는 주체**다. `내부`는 규칙의 성립이 스케줄러·복구 서비스에 달려 있다는 뜻이며, 엔드포인트 열이 비어 있다는 뜻이 아니다. 예를 들어 AP-NOTIFY-001(커밋 경계)과 AP-ORDER-003(자동확정 시각)은 여러 엔드포인트에서 관찰되지만 규칙을 성립시키는 주체는 `afterCommit` 훅과 자동확정 스케줄러뿐이므로 `내부`다. 괄호 주석이 붙은 `내부(…)` 행은 그 예외 경로를 덧붙인 것일 뿐 같은 규칙이다.

| 요구사항 | 사용자 엔드포인트 | 내부 트리거 | 구분 |
|---|---|---|---|
| AP-REG-001 | 2, 7, 13 | — | 사용자 |
| AP-REG-002 | 7, 13 | — | 사용자 |
| AP-REG-003 | 7, 10, 11, 13 | 에이전트 만료 | 사용자 |
| AP-REG-004 | 10, 11 | — | 사용자 |
| AP-REG-005 | 4, 8, 9, 10, 11, 12 | — | 사용자 |
| AP-REG-006 | 11, 12, 13 | — | 사용자 |
| AP-REG-007 | 13 | — | 사용자 |
| AP-REG-008 | 1, 2, 3, 4, 5, 6 | 지연 해지 마무리 | 사용자 |
| AP-MATCH-001 | 7, 10, 11, 13, 15 | 더치 틱, 복구 스캔, 예약 만료 | 사용자 + 내부 |
| AP-MATCH-002 | — | 매물 등록·수정 트리거 매칭 | 내부 |
| AP-MATCH-003 | 7, 10, 11, 13 | 복구 스캔 | 사용자 + 내부 |
| AP-MATCH-004 | — | 모든 매칭 트리거의 SQL 후보 선별 | 내부 |
| AP-MATCH-005 | 7, 23, 24 | 상세 매칭 | 사용자 + 내부 |
| AP-MATCH-006 | 7, 10 | 상세 매칭 | 사용자 + 내부 |
| AP-MATCH-007 | 7, 14 | 상세 매칭 | 사용자 + 내부 |
| AP-MATCH-008 | 14, 15 | 매물 등록·수정 트리거 매칭 | 사용자 + 내부 |
| AP-MATCH-009 | — | 더치 틱, 체결 시각 계산 | 내부 |
| AP-PAY-001 | 14, 15 | 매칭 선점 트랜잭션 | 사용자 + 내부 |
| AP-PAY-002 | 3 | 승인 마커 커밋과 (구독, 결제일, 금액) 축 직렬화 불변식, 지연 승인 재개 | 사용자 + 내부 |
| AP-PAY-003 | 14, 16, 19 | 결과 트랜잭션 | 사용자 + 내부 |
| AP-PAY-004 | 13, 14, 19 | 결과 트랜잭션, 다음 후보 매칭 | 사용자 + 내부 |
| AP-PAY-005 | 9, 14, 15, 17 | 결과 트랜잭션 | 사용자 + 내부 |
| AP-PAY-006 | — | 결제 이력 조회 대사(자동구매 전용) | 내부 |
| AP-PAY-007 | 9, 17, 18, 19 | 결제 이력 조회 대사 | 내부(조회는 사용자) |
| AP-PAY-008 | 5, 6, 26 | 승인 후 확정 실패 복구 | 내부(대사는 관리자) |
| AP-PAY-009 | 7, 13, 14, 15 | 멱등 레코드 정리 | 사용자 |
| AP-PAY-010 | 14, 15 | 자동구매 승인 | 사용자 + 내부 |
| AP-REC-001 | 18, 19, 25, 26 | — | 관리자 |
| AP-REC-002 | — | 서버 재시작 복구, 지연 승인 재개 | 내부 |
| AP-REC-003 | — | 에이전트 만료 | 내부 |
| AP-NOTIFY-001 | 1, 4, 6, 20, 21, 22, 23, 24 | 커밋 이후 알림 | 내부 |
| AP-NOTIFY-002 | — | 커밋 이후 알림 | 내부 |
| AP-NOTIFY-003 | 1, 8, 9, 16, 17, 19 | 커밋 이후 알림 | 내부(노출 규칙은 응답에도 적용) |
| AP-ORDER-001 | 14, 15, 16, 20, 21, 22 | — | 사용자 |
| AP-ORDER-002 | 21 | 자동 구매확정 | 사용자 + 내부 |
| AP-ORDER-003 | 16, 20, 23 | 자동 구매확정 | 내부 |
| AP-ORDER-004 | 5, 6, 21, 25 | 정산 이체 실행·복구, 보류 이체 해소 | 사용자 + 내부 |
| AP-ORDER-005 | 22 | — | 사용자 |
| AP-ORDER-006 | 23, 24 | 판매 정지 만료 | 관리자 + 내부 |
| AP-ORDER-007 | 5, 6, 17, 22, 24, 26 | 환불 이체 실행·복구, 보류 이체 해소 | 사용자 + 내부 |
| AP-ORDER-008 | 21, 22, 24, 25, 26 | 정산·환불 복구, 실패 이체 재시도 | 사용자 + 내부 |
| AP-TEST-001 | — | 검증 요구사항(엔드포인트 아님) | 검증 |
| AP-TEST-002 | — | 검증 요구사항(엔드포인트 아님) | 검증 |
| AP-TEST-003 | — | 검증 요구사항(엔드포인트 아님) | 검증 |
| AP-TEST-004 | — | 검증 요구사항(엔드포인트 아님) | 검증 |

숫자는 §6.1의 엔드포인트 번호다. **§6.1과 §6.3은 하나의 (엔드포인트, 요구사항) 쌍 집합에서 생성한 두 방향 뷰이므로 항상 서로를 함축한다.** `n`이 §6.3의 `AP-X` 행에 있으면 §6.1의 `n`행에도 `AP-X`가 있고, 그 역도 같다.

- 스케줄러 전용 요구사항(AP-MATCH-002·004·009, AP-PAY-006, AP-REC-002·003, AP-NOTIFY-002)은 `내부`로만 표기된다.
- AP-PAY-002는 마커·직렬화 자체는 내부지만, 엔드포인트 3(카드 교체)이 `REQUESTED`/`UNKNOWN` 결제 존재 시 `409 PAYMENT_IN_PROGRESS`로 직렬화 불변식을 지키므로 사용자 엔드포인트를 하나 갖는다.
- AP-MATCH-007의 엔드포인트 14는 **`quantity` 파라미터의 부재**로, AP-ORDER-001의 엔드포인트 22는 **구매자 변심 취소 경로의 부재(구매자 호출은 403)** 로 요구사항을 구현한다. 기능의 부재도 계약이다.
- `AP-TEST-*`는 검증 요구사항이므로 엔드포인트를 갖지 않는다.

### 6.4 외부 호출 · `financial_operation` 매핑

각 외부 호출 지점의 소유 도메인 리소스, `owner_type`/`operation_type`, 부모·자식 관계, 허용 전이, 근거 요구사항, 그리고 이를 보여주는 시퀀스를 정리한다. 시퀀스 열은 §6.5의 Task 5 다이어그램 목록을 **참조**하는 값이다(다이어그램의 정본은 Task 5다). 해당 호출을 담는 다이어그램이 없으면 `—`로 두며 없는 ID를 만들지 않는다.

| 트리거(엔드포인트 또는 내부) | 소유 리소스 | `owner_type` | `operation_type` | 부모·자식 | 허용 전이 | 요구사항 | 시퀀스 |
|---|---|---|---|---|---|---|---|
| 1 `POST /api/payment-methods/automatic` — 2단계 `subscriptionPayment` | `payment_method` | `PAYMENT_METHOD` | `SUBSCRIPTION_REGISTER` | 원 mutation, `parent = NULL` | `PREPARED → STARTED → SUCCEEDED\|FAILED\|UNKNOWN` | AP-REG-008 | SEQ-01(등록 선행조건으로 등장) |
| 1의 1단계 `createSubscriptionService` | `payment_method` | `PAYMENT_METHOD` | `SUBSCRIPTION_REGISTER` | 자식, `parent = PREPARED 상태의 원 등록 작업`, 자기 행에 새 기관거래고유번호 | `PREPARED → STARTED → SUCCEEDED\|FAILED\|UNKNOWN` | AP-REG-008 | SEQ-01(서비스 생성 단계) |
| 1의 1단계 유실 복구 | `payment_method` | `PAYMENT_METHOD` | `HISTORY_LOOKUP` | 자식, `parent = 서비스 생성 작업` | `PREPARED → STARTED → SUCCEEDED\|FAILED\|UNKNOWN`, `UNKNOWN → REVIEW_REQUIRED` | AP-REG-008 | SEQ-01(`inquireSubscriptionService` 조회 전용) |
| 1의 2단계 유실 복구 | `payment_method` | `PAYMENT_METHOD` | `HISTORY_LOOKUP` | 자식, `parent = 등록 작업` | `PREPARED → STARTED → SUCCEEDED\|FAILED\|UNKNOWN`, `UNKNOWN → REVIEW_REQUIRED` | AP-REG-008 | SEQ-01(조회 전용 복구 분기) |
| 3 `PATCH /api/payment-methods/{paymentMethodId}`(카드 교체) | `payment_method` | `PAYMENT_METHOD` | `SUBSCRIPTION_UPDATE` | 원 mutation, `parent = NULL` | 동일 | AP-REG-008 | — |
| 3의 유실 복구(효과 멱등 재호출, 최대 1회) | `payment_method` | `PAYMENT_METHOD` | `SUBSCRIPTION_UPDATE` | 자식, `parent = 원 교체 작업`, 새 기관거래고유번호, 같은 `subscriptionId`+`cardNo` | `PREPARED → STARTED → SUCCEEDED\|FAILED\|UNKNOWN`, `UNKNOWN → REVIEW_REQUIRED` | AP-REG-008 | — |
| 4 `DELETE /api/payment-methods/{paymentMethodId}` | `payment_method` | `PAYMENT_METHOD` | `SUBSCRIPTION_CANCEL` | 원 mutation, `parent = NULL` | 동일 | AP-REG-008 | SEQ-12 |
| 4의 유실 복구(멱등 취소 재호출) | `payment_method` | `PAYMENT_METHOD` | `SUBSCRIPTION_CANCEL` | 자식, `parent = 원 해지 작업`, 새 기관거래고유번호 | `PREPARED → STARTED → SUCCEEDED\|FAILED\|UNKNOWN` | AP-REG-008 | SEQ-12 |
| 지연 해지 마무리(내부) | `payment_method` | `PAYMENT_METHOD` | `SUBSCRIPTION_CANCEL` | 원 mutation(지연분), `parent = NULL` | 동일 | AP-REG-008, AP-REG-005 | SEQ-12 |
| 5 `POST /api/linked-accounts` | `linked_account` | `LINKED_ACCOUNT` | `ACCOUNT_AUTH_OPEN` | 원 mutation, `parent = NULL` | 동일 | AP-REG-008 | SEQ-14(연결계좌 검증 단계) |
| 6 `POST /api/linked-accounts/{linkedAccountId}/verify` | `linked_account` | `LINKED_ACCOUNT` | `ACCOUNT_AUTH_CHECK` | 자식, `parent = ACCOUNT_AUTH_OPEN` | 동일 | AP-REG-008 | SEQ-14(연결계좌 검증 단계) |
| 자동구매 승인(내부, 매칭 서비스) | `payment` | `PAYMENT` | `CARD_AUTHORIZE` | 원 mutation, `parent = NULL` | 동일. **`STARTED` 이후 재승인 0회** | AP-PAY-002, AP-PAY-010 | SEQ-04(성공), SEQ-05(명확한 거절) |
| 승인 직전 사전 이력 건수 조회(내부, 자동구매 전용) | `payment` | `PAYMENT` | `HISTORY_LOOKUP` | 자식, `parent = PREPARED 상태의 원 CARD_AUTHORIZE`, 자기 행에 새 기관거래고유번호 | `PREPARED → STARTED → SUCCEEDED\|FAILED\|UNKNOWN` | AP-PAY-002 | SEQ-04(정본 메커니즘) |
| 14 `POST /api/listings/{listingId}/purchase` | `payment` | `PAYMENT` | `CARD_AUTHORIZE` | 원 mutation, `parent = NULL` | 동일 | AP-PAY-010, AP-PAY-009 | SEQ-09 |
| 15 `POST /api/price-offers/{priceOfferId}/purchase` | `payment` | `PAYMENT` | `CARD_AUTHORIZE` | 원 mutation, `parent = NULL` | 동일 | AP-PAY-010, AP-PAY-009 | SEQ-09 |
| 결제 이력 조회 대사(내부, 자동구매 전용, 5·15·30·60·120초) | `payment` | `PAYMENT` | `HISTORY_LOOKUP` | 자식, `parent = CARD_AUTHORIZE`, 매 호출 새 기관거래고유번호 | `PREPARED → STARTED → SUCCEEDED\|FAILED\|UNKNOWN`, `UNKNOWN → REVIEW_REQUIRED` | AP-PAY-006, AP-PAY-007 | SEQ-06 |
| 수동·제안 결제의 `UNKNOWN`(§4.3) | `payment` | `PAYMENT` | **없음(외부 호출 0회)** | 자식 작업을 만들지 않는다 | `UNKNOWN → REVIEW_REQUIRED` | AP-PAY-005, AP-PAY-007 | — |
| 19 `POST /api/admin/payments/{paymentId}/reconcile` | `payment` | `PAYMENT` | `HISTORY_LOOKUP`(자동구매 근거 조회만, 수동·제안은 호출 없음) | 자식, `parent = CARD_AUTHORIZE` | 소유 작업 `REVIEW_REQUIRED → SUCCEEDED\|FAILED` | AP-REC-001 | SEQ-07 |
| 21 `POST /api/orders/{orderId}/confirm` 이후 이체(내부) | `settlement` | `SETTLEMENT` | `ACCOUNT_TRANSFER` | 원 mutation, `parent = NULL` | `PREPARED → STARTED → SUCCEEDED\|FAILED\|UNKNOWN` | AP-ORDER-004, AP-ORDER-008 | SEQ-14 |
| 자동 구매확정 이후 이체(내부) | `settlement` | `SETTLEMENT` | `ACCOUNT_TRANSFER` | 원 mutation, `parent = NULL` | 동일 | AP-ORDER-003, AP-ORDER-004 | SEQ-14 |
| 24 `SELLER_WON` 이후 이체(내부) | `settlement` | `SETTLEMENT` | `ACCOUNT_TRANSFER` | 원 mutation, `parent = NULL` | 동일 | AP-ORDER-006, AP-ORDER-004 | SEQ-14(정산 이체 다이어그램. SEQ-15는 환불 전용) |
| 정산 `UNKNOWN` 복구(내부) | `settlement` | `SETTLEMENT` | `HISTORY_LOOKUP` | 자식, `parent = ACCOUNT_TRANSFER` | `UNKNOWN → SUCCEEDED\|FAILED\|REVIEW_REQUIRED` | AP-ORDER-008 | SEQ-14 |
| 정산 `FAILED` 재시도(내부, 계좌 수정 후) | `settlement` | `SETTLEMENT` | `ACCOUNT_TRANSFER` | 자식, `parent = 실패한 원 이체`, 새 기관거래고유번호 | `PREPARED → STARTED → SUCCEEDED\|FAILED\|UNKNOWN` | AP-ORDER-008 | — |
| 25 `POST /api/admin/settlements/{settlementId}/reconcile` | `settlement` | `SETTLEMENT` | `HISTORY_LOOKUP`(근거 조회만) | 자식, `parent = ACCOUNT_TRANSFER` | 소유 작업 `REVIEW_REQUIRED → SUCCEEDED\|FAILED` | AP-REC-001, AP-ORDER-008 | SEQ-14 |
| 22 `POST /api/orders/{orderId}/cancel` 이후 이체(내부) | `refund` | `REFUND` | `ACCOUNT_TRANSFER` | 원 mutation, `parent = NULL` | `PREPARED → STARTED → SUCCEEDED\|FAILED\|UNKNOWN` | AP-ORDER-005, AP-ORDER-007 | SEQ-15 |
| 24 `BUYER_WON` 이후 이체(내부) | `refund` | `REFUND` | `ACCOUNT_TRANSFER` | 원 mutation, `parent = NULL` | 동일 | AP-ORDER-006, AP-ORDER-007 | SEQ-15 |
| 승인 후 확정 실패 보상 이체(내부) | `refund`(`order_id` NULL) | `REFUND` | `ACCOUNT_TRANSFER` | 원 mutation, `parent = NULL` | 동일 | AP-PAY-008 | SEQ-08 |
| 보류 환불 해소 이체(내부, 계좌 인증 직후) | `refund` | `REFUND` | `ACCOUNT_TRANSFER` | 원 mutation, `parent = NULL` | 동일 | AP-ORDER-007 | SEQ-15 |
| 환불 `UNKNOWN` 복구(내부) | `refund` | `REFUND` | `HISTORY_LOOKUP` | 자식, `parent = ACCOUNT_TRANSFER` | `UNKNOWN → SUCCEEDED\|FAILED\|REVIEW_REQUIRED` | AP-ORDER-008 | SEQ-15, SEQ-08(보상 환불) |
| 환불 `FAILED` 재시도(내부, 계좌 수정 후) | `refund` | `REFUND` | `ACCOUNT_TRANSFER` | 자식, `parent = 실패한 원 이체`, 새 기관거래고유번호 | `PREPARED → STARTED → SUCCEEDED\|FAILED\|UNKNOWN` | AP-ORDER-008 | — |
| 26 `POST /api/admin/refunds/{refundId}/reconcile` | `refund` | `REFUND` | `HISTORY_LOOKUP`(근거 조회만) | 자식, `parent = ACCOUNT_TRANSFER` | 소유 작업 `REVIEW_REQUIRED → SUCCEEDED\|FAILED` | AP-REC-001, AP-PAY-008, AP-ORDER-008 | SEQ-15 |
| 서버 재시작 복구(내부) | `payment`(자동구매)·`settlement`·`refund` | 각 소유 타입 | `HISTORY_LOOKUP` | 자식, `parent = 원 작업` | `UNKNOWN → SUCCEEDED\|FAILED\|REVIEW_REQUIRED` | AP-REC-002, AP-ORDER-008 | SEQ-06, SEQ-14, SEQ-15 |

**카드 취소 operation은 이 표에 없다.** 어떤 트리거도 `deleteTransaction`을 호출하지 않으며 환불은 전부 `ACCOUNT_TRANSFER`다.

`—`인 행은 다이어그램이 없다는 뜻일 뿐이며 계약이 약하다는 뜻이 아니다. 해당 호출의 마커·부모·전이 규칙은 이 표와 §1.7이 규정한다.

### 6.5 Task 5 시퀀스 목록(참조 전용)

Task 5는 아래 **15개** 다이어그램을 만든다. 제목은 고정값이며 **이 절은 §6.4의 시퀀스 열이 가리키는 대상을 확인하기 위한 읽기 전용 참조**다. 다이어그램의 범위와 내용은 Task 5의 산출물이 정한다.

| ID | 제목 |
|---|---|
| SEQ-01 | 등록과 기존 매물 탐색 |
| SEQ-02 | 신규 매물 즉시 매칭 |
| SEQ-03 | 더치 틱과 AVAILABLE 복구 스캔 |
| SEQ-04 | 카드 자동결제 성공 |
| SEQ-05 | 명확한 카드 거절과 다음 후보 |
| SEQ-06 | UNKNOWN 조회 후 성공 |
| SEQ-07 | REVIEW_REQUIRED 관리자 조정 |
| SEQ-08 | 승인 후 DB 확정 실패와 환불 이체 보상 |
| SEQ-09 | 자동매칭·수동구매·두 서버가 한 매물 경쟁 |
| SEQ-10 | 두 매물이 한 에이전트 경쟁 |
| SEQ-11 | 만료와 PAYMENT_PENDING 경쟁 |
| SEQ-12 | 자동결제 카드 해지 |
| SEQ-13 | 커밋 후 SMS 실패 |
| SEQ-14 | 구매확정·자동확정과 판매자 정산 |
| SEQ-15 | 판매자 취소·분쟁 승소와 계좌 환불 |
