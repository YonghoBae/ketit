# 자동구매 기능 요구사항 정의서

> 파생 원본: `docs/superpowers/specs/2026-08-25-getit-design.md` (§§1–15)
> 제공자 계약: `docs/integrations/ssafy-card-payment-contract.md` (VERDICT: PASS, 2026-08-26)
> 작성일: 2026-08-26. 이 문서의 요구사항 ID는 ERD·API 명세·시퀀스 다이어그램이 참조하는 유일한 식별자 집합이다. ID를 지우거나 번호를 재사용하지 않는다.

## 목차

- [1. 목적과 범위](#1-목적과-범위)
- [2. 액터](#2-액터)
- [3. 상태 정의](#3-상태-정의)
- [4. 등록·수정·종료 요구사항](#4-등록수정종료-요구사항)
- [5. 매칭 요구사항](#5-매칭-요구사항)
- [6. 카드 결제·복구 요구사항](#6-카드-결제복구-요구사항)
- [7. 알림 요구사항](#7-알림-요구사항)
- [8. 정산·환불 연계 요구사항](#8-정산환불-연계-요구사항)
- [9. 비기능 요구사항](#9-비기능-요구사항)
- [10. 인수 조건](#10-인수-조건)
- [11. 추적성 매트릭스](#11-추적성-매트릭스)

## 1. 목적과 범위

조건 등록부터 카드 자동결제 결과 확정, 실패 복구, 알림까지를 정의한다.

### 1.1 범위 안

- 자동구매 에이전트(조건)의 등록·수정·연장·취소·만료·재생성
- 매물/에이전트/더치 틱/복구 스캔이 촉발하는 매칭과 우선순위
- 매물 선점, SSAFY 금융망 `정기결제 즉시 결제` 승인 한 번, 결과 확정
- 불명확 응답 대사(reconciliation), 재시작 복구, 관리자 확인
- 웹 알림과 SMS 보조 알림
- 자동구매 주문의 구매확정·정산, 판매자 취소·분쟁으로 인한 환불 이체 연계

### 1.2 범위 밖

- 실제 PG 결제, 암표 규제 대응, 실제 예매처 연동
- GETIT 지갑·충전·출금·예치금 잠금, 플랫폼 수수료 계산
- 원 카드 거래 취소(`deleteTransaction`). 카드번호·CVC 원문 요구, 정기결제 즉시 결제의 취소 식별자 부재, 청구서 발행 후 취소 불가라는 세 제약으로 배제한다. 환불은 플랫폼 정산 계좌에서 구매자 인증 계좌로의 전액 이체로만 수행한다.
- 부분 구매, 부분 환불, 여러 카드 연속 승인 시도, 에이전트 일시정지·자동 연장·자동 재생성

### 1.3 요구사항 매니페스트

아래 표가 규범(normative) 원본이다. ID와 규칙 문장은 변경하지 않으며, 하위 산출물은 이 ID만 사용한다. 각 ID는 §4–§9에 원자적 한국어 요구사항으로, §10에 `AC-<ID>` 인수 조건 한 행으로 정확히 한 번씩 대응한다.

| ID | Normative rule |
|---|---|
| AP-REG-001 | Registration requires an ACTIVE owned payment method, performance, max unit price, quantity, and expiry. |
| AP-REG-002 | Registration does not check card balance or available credit. |
| AP-REG-003 | Expiry is at most 24 hours and never later than the performance's final session start. |
| AP-REG-004 | ACTIVE edit or extension updates created_at and version. |
| AP-REG-005 | PAYMENT_PENDING and terminal agents reject edit, extension, and cancellation. |
| AP-REG-006 | Pause, automatic extension, and automatic recreation do not exist. |
| AP-REG-007 | Recreate copies conditions into a new id and created_at after payment-method validation. |
| AP-REG-008 | Revocation terminates linked ACTIVE agents and is deferred for PAYMENT_PENDING agents. |
| AP-MATCH-001 | All five matching trigger classes execute immediately or through the recovery scan. |
| AP-MATCH-002 | Listing-triggered candidates use agent.created_at then agent.id. |
| AP-MATCH-003 | Agent/recovery candidates use listing.created_at then listing.id and reapply agent priority. |
| AP-MATCH-004 | Candidate prefilter uses performance, optional session, exact quantity, max price, and active/available states. |
| AP-MATCH-005 | Detail matching applies seat, floor, number, adjacency, delivery, and seller-rating rules. |
| AP-MATCH-006 | Buyer NULL allows all; missing required seller data mismatches. |
| AP-MATCH-007 | Partial purchase is forbidden and quantity must match exactly. |
| AP-MATCH-008 | The listing row lock precedes conditional agent claim, and listing-triggered automatic matching wins a concurrent manual purchase for that listing. |
| AP-MATCH-009 | Dutch unit price is calculated at match time and snapshotted. |
| AP-PAY-001 | Claim transaction writes listing/agent PAYMENT_PENDING and payment REQUESTED. |
| AP-PAY-002 | Before one external authorization after claim commit, a durable provider request id and start marker are committed; once marked, retry or restart uses history lookup only. |
| AP-PAY-003 | Success writes payment SUCCEEDED, order PAID, listing SOLD, and agent DONE atomically. |
| AP-PAY-004 | Clear decline writes payment FAILED, listing AVAILABLE, and agent PAYMENT_FAILED, then matches the next candidate. |
| AP-PAY-005 | Ambiguous response writes only payment UNKNOWN; listing and agent stay PAYMENT_PENDING. |
| AP-PAY-006 | Reconciliation polls at 5, 15, 30, 60, and 120 seconds from UNKNOWN. |
| AP-PAY-007 | After 120 seconds only payment becomes REVIEW_REQUIRED and no second authorization occurs. |
| AP-PAY-008 | Approval followed by local failure retries finalization before refund-transfer compensation. |
| AP-PAY-009 | Institution transaction ID, internal provider request ID, scoped HTTP idempotency tuple, order listing, order payment, and non-null order agent are unique. |
| AP-PAY-010 | Manual and offer purchases use ordinary card payment; automatic purchase uses immediate subscription payment. |
| AP-REC-001 | Administrator reconciliation resolves REVIEW_REQUIRED through normal success or failure transitions. |
| AP-REC-002 | Server restart resumes REQUESTED and UNKNOWN reconciliation without a new charge. |
| AP-REC-003 | ACTIVE agents expire automatically; PAYMENT_PENDING agents resolve before termination. |
| AP-NOTIFY-001 | Web notification is persisted before post-commit SMS dispatch. |
| AP-NOTIFY-002 | SMS failure never rolls back or changes payment/order state. |
| AP-NOTIFY-003 | Card decline and review-required states notify the buyer without exposing provider secrets. |
| AP-ORDER-001 | Card-approved funds remain unsettled until buyer confirmation or automatic confirmation. |
| AP-ORDER-002 | Buyer confirmation creates settlement REQUESTED with order CONFIRMED atomically. |
| AP-ORDER-003 | Automatic confirmation occurs 24 hours after performance start unless disputed. |
| AP-ORDER-004 | Settlement transfers total amount to the verified seller account outside the DB transaction. |
| AP-ORDER-005 | Seller cancellation before ticket sent creates refund REQUESTED and order REFUND_PENDING. |
| AP-ORDER-006 | Buyer dispute victory creates refund REQUESTED and order REFUND_PENDING. |
| AP-ORDER-007 | Refund success ends as CANCELLED or REFUNDED according to its cause. |
| AP-ORDER-008 | Settlement/refund persist a durable request-start marker before one external call; afterward UNKNOWN recovery uses history lookup only and may become REVIEW_REQUIRED. |
| AP-TEST-001 | MySQL concurrency proves one order per listing and one successful order per agent. |
| AP-TEST-002 | Contract doubles cover success, decline, timeout, lost response, delayed result, and malformed response. |
| AP-TEST-003 | Restart recovery and refund-transfer compensation are verified. |
| AP-TEST-004 | SMS failure after commit is verified not to alter the transaction result. |

## 2. 액터

- 구매자
- 판매자
- 관리자
- API
- 매칭 서비스
- 더치 틱 스케줄러
- AVAILABLE 매물 복구 스케줄러
- 에이전트 만료 스케줄러
- 결제 조회·조정 스케줄러
- 정산·환불 복구 서비스
- SSAFY 교육용 금융망
- 웹 알림 저장소
- SMS 제공자

## 3. 상태 정의

자동구매가 사용하는 상태 집합은 아래로 고정한다. 이 목록에 없는 상태는 만들지 않는다.

```text
payment_method       = ACTIVE, REVOKED
listing              = AVAILABLE, RESERVED, PAYMENT_PENDING, SUSPENDED_BY_POLICY, SOLD
agent                = ACTIVE, PAYMENT_PENDING, DONE, PAYMENT_FAILED,
                       PAYMENT_METHOD_INVALID, CANCELLED, EXPIRED
payment              = REQUESTED, UNKNOWN, SUCCEEDED, FAILED, REVIEW_REQUIRED, CANCELLED
order                = PAID, TICKET_SENT, CONFIRMED, REFUND_PENDING,
                       CANCELLED, DISPUTED, REFUNDED
settlement           = REQUESTED, UNKNOWN, SUCCEEDED, FAILED, REVIEW_REQUIRED
refund               = REQUESTED, UNKNOWN, SUCCEEDED, FAILED, REVIEW_REQUIRED
financial_operation  = PREPARED, STARTED, UNKNOWN, SUCCEEDED, FAILED, REVIEW_REQUIRED
seller_status        = ACTIVE, TEMPORARILY_SUSPENDED, PERMANENTLY_SUSPENDED
```

### 3.1 상태 해석 규칙

- 카드 승인 응답이 불명확할 때 `REVIEW_REQUIRED`로 바뀌는 것은 `payment`뿐이다. 같은 건의 `listing`과 `agent`는 `PAYMENT_PENDING`으로 남는다.
- `settlement`와 `refund`는 각자의 `UNKNOWN` 대사가 실패하면 독립적으로 자신의 `REVIEW_REQUIRED`가 될 수 있다.
- `payment = CANCELLED`는 "환불 완료로 결제가 상쇄됨"을 의미하며 `refund = SUCCEEDED`와 같은 트랜잭션에서 기록한다. 카드 거래 취소를 뜻하지 않는다.
- 에이전트 종결 상태는 `DONE`, `PAYMENT_FAILED`, `PAYMENT_METHOD_INVALID`, `CANCELLED`, `EXPIRED`다.
- `financial_operation` 전이는 `PREPARED → STARTED → SUCCEEDED|FAILED|UNKNOWN`, `UNKNOWN → SUCCEEDED|FAILED|REVIEW_REQUIRED`, `REVIEW_REQUIRED → SUCCEEDED|FAILED`(관리자)뿐이다. 원 mutation은 `PREPARED`에서만 발행하고, `STARTED` 이후에는 조회 작업 또는 소유 워크플로가 허용하는 멱등 취소 재호출만 생성한다. 두 경우 모두 원 작업을 `parent_operation_id`로 참조하는 새 `PREPARED` 작업이며 새 기관거래고유번호와 자체 시작 마커를 쓴다.
- `financial_operation.owner_type`은 `PAYMENT_METHOD`, `LINKED_ACCOUNT`, `PAYMENT`, `SETTLEMENT`, `REFUND`. `operation_type`은 `SUBSCRIPTION_REGISTER`, `SUBSCRIPTION_UPDATE`, `SUBSCRIPTION_CANCEL`, `ACCOUNT_AUTH_OPEN`, `ACCOUNT_AUTH_CHECK`, `CARD_AUTHORIZE`, `ACCOUNT_TRANSFER`, `HISTORY_LOOKUP`. 카드 취소 operation은 존재하지 않으며 환불은 `owner_type = REFUND` + `ACCOUNT_TRANSFER`를 쓴다.

### 3.2 고정 값

- 거래방식 enum은 `PIN`, `ONSITE`, `SHIPPING`, `OTHER`이고 UI 표기는 `PIN`, `현장`, `배송`, `기타`다. 교집합 선택 순서는 `PIN → ONSITE → SHIPPING → OTHER`.
- 좌석유형은 `RESERVED`, `STANDING`. 매물 유형은 `NORMAL`, `DUTCH`.
- 배송비는 `SHIPPING`일 때 정확히 3,000원, 그 외 0원. 플랫폼 수수료는 0원.
- 분쟁 사유는 `TICKET_NOT_DELIVERED`, `TICKET_INFO_MISMATCH`, `FALSE_ADJACENCY`, `UNUSABLE_OR_DUPLICATE_TICKET`, `FALSE_FACE_VALUE`, `OTHER`. 분쟁 상태는 `OPEN`, `RESOLVED`, 판정은 `BUYER_WON`, `SELLER_WON`.
- 판매자 위반 유형은 `FALSE_ADJACENCY` 하나다. `sell_suspended_until`은 임시 정지에만 존재하고 영구 정지는 종료 시각이 없다.
- 금액은 음이 아닌 정수 KRW, 시각은 API에서 ISO-8601 `+09:00`, 저장은 MySQL `DATETIME(6)` UTC, 변환 기준은 `Asia/Seoul`이다.

## 4. 등록·수정·종료 요구사항

- **AP-REG-001** 구매자는 ACTIVE 상태의 본인 자동결제 카드, 공연, 장당 최대가격, 매수, 만료시각을 지정해야 한다.
  - 선택 조건은 회차, 좌석등급(복수), 좌석유형, 층(복수), 앞번호 상한, 연석, 거래방식(복수), 판매자 최소평점이다.
  - 앞번호 상한은 좌석유형을 선택했을 때만 입력할 수 있고, 연석은 지정석 2매 이상일 때만 노출한다. 구역은 에이전트 조건에 넣지 않는다.
  - 새 에이전트는 `version = 0`, `status = ACTIVE`로 생성한다.
- **AP-REG-002** 등록 시 카드 한도나 결제 가능 금액을 조회하지 않는다.
  - 카드 한도·상태 판단은 체결 시각의 승인 호출에서만 이뤄진다. 한도 초과는 AP-PAY-004의 명확한 실패로 처리한다.
- **AP-REG-003** 만료시각은 현재부터 최대 24시간이며 공연 마지막 회차 시작시각을 넘지 않는다.
  - 등록·연장 화면은 `10분 / 30분 / 1시간 / 3시간` 빠른 선택과 직접 입력을 제공한다.
  - 두 상한 중 하나라도 넘는 요청은 도메인 검증 실패로 거부하고 에이전트를 생성·갱신하지 않는다.
- **AP-REG-004** ACTIVE 상태의 수정·연장은 created_at과 version을 갱신한다.
  - 수정 대상은 조건, 장당 최대가격, 매수, 자동결제 카드, 만료시각이다.
  - `created_at` 갱신으로 에이전트는 우선순위 대기열 뒤로 이동한다. 오래된 에이전트를 고쳐 쓰거나 반복 연장해 1순위를 영구 점유하는 것을 막기 위한 규칙이다.
- **AP-REG-005** PAYMENT_PENDING 및 종결 상태는 수정·연장·취소를 거부한다.
  - `PAYMENT_PENDING`부터는 조회만 허용한다. 거부는 상태 충돌로 응답하며 어떤 상태도 바꾸지 않는다.
- **AP-REG-006** 일시정지·자동 연장·자동 재생성은 제공하지 않으며, 사용자 호출 재생성은 AP-REG-007로만 수행한다.
  - 잠시 멈추려면 취소하고 다시 등록한다. 새 에이전트는 새 `created_at`으로 우선순위를 받는다.
- **AP-REG-007** 본인 소유 ACTIVE 자동결제 카드로 조건을 복사해 새 id, created_at, version 0의 에이전트를 생성한다.
  - 원본 에이전트의 종결 상태는 그대로 유지하고, 카드가 `REVOKED`이거나 타인 소유면 생성하지 않는다.
- **AP-REG-008** 결제수단 등록·수정·해지와 계좌 인증은 외부 호출 전에 financial_operation 시작 마커를 커밋한다. 시작 후에는 제공자 조회·멱등 기능으로만 복구하고 mutation을 반복하지 않는다. 결제수단 해지는 연결된 ACTIVE 에이전트를 PAYMENT_METHOD_INVALID로 종료하고 PAYMENT_PENDING 에이전트는 결제 결과 확정 뒤 해지한다.
  - GETIT은 카드번호 전체와 CVC를 저장하지 않는다. 금융망 정기결제 식별자, 카드사, 마스킹 번호, 별칭만 저장한다.
  - 등록은 `createSubscriptionService`(고유 서비스명으로 정기결제 서비스 생성, `REC.serviceId` 저장)와 `subscriptionPayment` 두 호출의 복합 작업이다. 1단계 응답 유실은 재호출 없이 `inquireSubscriptionService` 목록의 고유 서비스명 조회로만 판별하고, 2단계 응답 유실도 재호출 없이 `inquireSubscriptionList`의 고유 서비스명 조회로만 판별한다. 같은 카드를 여러 번 등록하는 것은 허용되며(결제수단마다 별도 서비스·구독) GETIT은 카드번호를 저장하지 않으므로 동일 카드 중복을 탐지하지 않는다. 해지 응답 유실은 원 작업을 `parent_operation_id`로 참조하는 새 `PREPARED` `SUBSCRIPTION_CANCEL` 작업에서 같은 `subscriptionId`로 재호출해 판별한다. `E4037`(이미 해지)이 원 요청 도달을 확인해 주므로 이 재호출은 해지 효과를 중복 적용하지 않으며, 따라서 mutation을 반복하는 것이 아니다.

## 5. 매칭 요구사항

- **AP-MATCH-001** 다섯 종류의 매칭 트리거는 즉시 실행되거나 복구 스캔으로 실행된다. 트리거는 매물이 거래 가능 상태로 등록·수정된 순간, 가격제안 예약이 만료·취소되어 매물이 AVAILABLE로 복귀한 순간, 더치옥션 가격이 한 칸 내려간 순간(1분 스케줄), 에이전트가 등록·수정으로 ACTIVE가 된 순간, 그리고 AVAILABLE 매물 주기 재검사다.
  - 복구 스캔은 정상 경로가 아니라 이벤트 유실과 서버 중단을 메꾸는 안전망이다.
  - 매물별 매칭 함수는 멱등하다. 첫 줄에서 매물 상태가 `AVAILABLE`이 아니면 종료하므로 즉시 실행과 스캔이 겹쳐도 주문을 중복 생성하지 않는다. 별도 분산 락과 이벤트 큐를 두지 않는다.
- **AP-MATCH-002** 매물에서 시작한 매칭은 후보 에이전트를 `agent.created_at ASC, agent.id ASC`로 확인한다.
- **AP-MATCH-003** 에이전트에서 시작한 매칭과 복구 스캔은 매물을 `listing.created_at ASC, listing.id ASC`로 확인하고, 각 매물에서 전체 에이전트 우선순위를 다시 적용한다.
  - 따라서 새 에이전트가 오래된 매물을 발견해도 더 먼저 등록된 에이전트가 있으면 그 에이전트가 체결된다.
- **AP-MATCH-004** SQL 후보 선별은 같은 공연, 선택된 경우의 회차, 정확히 일치하는 매수, `max_unit_price >= current_unit_price`, 에이전트 `ACTIVE`, 매물 `AVAILABLE`만 사용한다.
  - 전부 인덱스 조건이며 자식 테이블 JOIN을 만들지 않는다. 남은 후보 수십 건을 상세 매칭이 확인한다.
- **AP-MATCH-005** 연석 조건은 RESERVED·2매 이상에만 적용한다. 모든 좌석은 같은 회차·층·구역·열이고 번호가 존재하며 중복되지 않아야 하지만, 번호의 산술적 연속성은 요구하지 않고 판매자 표기를 신뢰한다. STANDING에는 연석 조건을 적용하지 않는다.
  - 상세 매칭은 좌석유형·좌석등급, 층, 앞번호 상한, 연석, 거래방식 교집합, 판매자 평점을 확인한다.
  - `max_front_number`는 `RESERVED`에서 좌석번호, `STANDING`에서 입장번호와 비교한다.
  - 앞번호 상한 판정은 **매물의 모든 번호가 상한 이하일 때만 통과**한다. 번호 하나라도 상한을 넘으면 불일치다. 최솟값만 보면 앞자리 1장과 뒷자리 1장을 묶은 2매 매물이 앞자리 조건을 통과해 버린다. 검색 필터도 같은 술어를 쓴다(`SRCH-FLT-007`).
  - 거래방식은 매물과 에이전트의 교집합이 하나라도 있으면 일치이고, 없으면 불일치다. 교집합이 여럿이면 서버가 `PIN → ONSITE → SHIPPING → OTHER` 고정 순서로 실제 주문 방식 하나를 고른다. 구매자에게 선호 순서를 입력받지 않는다.
  - 판매자 평점 조건은 `min_seller_trust_score` 이상인 판매자만 통과시킨다.
  - 연석 조건을 켠 에이전트는 `seller_attested_adjacent = true` 매물만 후보로 삼고, 다른 조건까지 충족하면 별도 구매자 확인 없이 §6의 자동결제를 즉시 실행한다.
- **AP-MATCH-006** 구매자 조건의 빈 값은 전부 허용이고, 매칭에 필요한 판매자 값이 없으면 불일치다.
  - 복수 선택 JSON 조건은 SQL NULL이 아니다. `[]`는 제한 없음, 비어 있지 않은 배열은 그중 하나 일치다.
  - `seat_type`, `session_id`, `max_front_number`, `min_seller_trust_score`의 NULL과 `adjacent_only = false`는 제한 없음을 뜻한다.
  - 따라서 판매자 필수 항목만 구매자 조건이 될 수 있다.
- **AP-MATCH-007** 부분 구매는 금지하고 매수는 정확히 일치해야 한다. 3매 매물을 2매만 살 수 없고, 2매 조건에 3매 매물은 잡히지 않는다.
- **AP-MATCH-008** 매물 행 잠금이 조건부 에이전트 선점보다 앞서고, 매물에서 시작한 자동 매칭은 같은 매물에 대한 동시 수동 구매를 이긴다.
  - 매칭은 `SELECT ... FOR UPDATE`로 매물 한 줄만 짧게 잡는다. 여러 행을 잡지 않는다.
  - 에이전트는 조회 잠금 없이 `UPDATE agent SET status = 'PAYMENT_PENDING' WHERE id = :id AND status = 'ACTIVE'`로 선점한다. 영향 행이 1인 트랜잭션만 결제를 계속하고, 0이면 해당 후보를 건너뛴다.
  - 수동 구매·가격제안 결제·예약 만료도 같은 매물 행 잠금을 지나므로, 먼저 잠금을 잡은 쪽이 이기고 진 쪽은 바뀐 상태를 보고 종료한다.
  - 자동 매칭이 동시 수동 구매를 이기는 근거는 매물 등록·수정 매칭이 그 매물의 등록·수정 트랜잭션 안에서, 이미 매물 행 잠금을 보유한 상태로 실행된다는 것이다. 따라서 그 경쟁에서는 자동 매칭이 항상 먼저 잠금을 보유한다.
  - 밀린 후보에게는 알림을 보내지 않는다.
- **AP-MATCH-009** 더치옥션 장당 가격은 `max(최저가, 시작가 - 하락폭 × ⌊(now - 시작시각) / 하락간격⌋)`로 체결 시각에 계산하고 `payment`와 `order`에 스냅샷한다.
  - 더치 가격은 DB에 갱신하지 않고 가격 변동 이력 테이블도 두지 않는다. 스냅샷 이후의 가격 하락은 확정된 주문 금액을 바꾸지 않는다.

## 6. 카드 결제·복구 요구사항

- **AP-PAY-001** 선점 트랜잭션은 listing과 agent를 PAYMENT_PENDING으로 바꾸고 payment REQUESTED를 저장한다.
  - 같은 트랜잭션에서 체결 단가, 매수, 거래방식, 배송비, 총액을 스냅샷한다. 총액은 `단가 × 매수 + 배송비`다.
- **AP-PAY-002** 선점 커밋 뒤 provider_request_id와 provider_request_started_at을 별도 커밋한 후 카드 승인 API를 한 번만 호출하며, 마커가 있으면 재시작·재시도는 이력 조회만 수행한다.
  - 마커에는 `provider_request_id`(GETIT 생성 불변 UUID), 승인 호출에 사용할 기관거래고유번호, 시작 시각, 그리고 대사 축인 (구독, 결제일, 금액)의 사전 이력 건수 스냅샷을 함께 커밋한다.
  - 외부 호출은 DB 트랜잭션 밖에서 수행한다. 기관거래고유번호는 모든 요청마다 새로 채번하고 재사용하지 않는다. 조회·복구 작업은 `parent_operation_id`로 원 작업을 참조한다.
  - 대사 축의 금액 비교에서 **정확히 1원인 이력 항목은 제외한다.** GETIT이 만드는 정기결제 서비스는 `monthlyPrice = 1`(KRW 센티널)·`billingCycle = MONTHLY`·`endDate` 미지정으로 등록하므로 제공자가 자체 일정으로 일으키는 월 정기 청구는 금액이 1원이고, GETIT 승인은 항상 1원보다 크다 — 단가 1,000원 단위와 `quantity >= 1`에서 나오는 불변식 `payment.total_amount >= 2`(ERD §4.5)가 이 배제 규칙의 근거다. 월 1원의 잔여 청구는 수용된 샌드박스 한계다.
  - 같은 (구독, 결제일, 금액) 축의 승인은 결과 확정 전까지 직렬화한다. 동일 결제수단에 `REQUESTED`나 `UNKNOWN` 결제가 있으면 새 승인 호출을 지연한다. 이 불변식이 없으면 이력 조회로 유실 응답을 판별할 수 없다.
- **AP-PAY-003** 성공은 payment SUCCEEDED, order PAID, listing SOLD, agent DONE을 원자적으로 기록한다.
- **AP-PAY-004** 명확한 실패는 payment FAILED, listing AVAILABLE, agent PAYMENT_FAILED로 기록하고 다음 후보를 매칭한다.
  - 여러 카드를 차례로 승인 시도하지 않는다. 구매자는 실패 원인을 확인한 뒤 AP-REG-007로 같은 조건의 새 에이전트를 등록할 수 있다.
  - "명확한 실패"의 판정 기준은 API 명세 §4.3의 응답 분류표가 정본이다. 문서화된 업무 거절 코드 목록에 정확히 들어맞는 응답만 `FAILED`이며 그 밖의 모든 응답은 `UNKNOWN`이다.
- **AP-PAY-005** 불명확 응답은 payment UNKNOWN으로 기록하고 listing과 agent는 PAYMENT_PENDING으로 유지한다.
  - 타임아웃, 응답 유실, 형식이 깨진 응답은 실패가 아니라 `UNKNOWN`이다. `UNKNOWN` 동안 매물을 다시 판매하지 않는다.
  - 분류의 기본값은 `UNKNOWN`이며 `FAILED`가 아니다. 전송 오류·HTTP 5xx·헤더 계열 오류·미지의 코드를 포함한 전체 분류표는 API 명세 §4.3에 있다. `FAILED`로 오분류하면 매물이 풀리고 에이전트가 종결해 되돌릴 수 없기 때문이다.
- **AP-PAY-006** UNKNOWN부터 5·15·30·60·120초에 이력을 조회한다.
  - 이 폴링은 **자동구매 경로(정기결제 즉시 결제, `agent_id` non-null) 전용**이다. `inquireSubscriptionHistory`가 구독 식별자만으로 조회되기 때문이다.
  - 수동·가격제안 결제는 일반 카드 결제이고 조회 API가 카드번호 원문과 CVC를 요구하는데 GETIT은 둘 다 저장하지 않으므로 **서버 측 조회 수단이 원천적으로 없다.** 따라서 폴링 0회이며 `UNKNOWN`을 기록한 같은 트랜잭션에서 곧바로 `REVIEW_REQUIRED`로 넘어가 관리자 대사로만 확정한다. 이 경우에도 재승인은 하지 않는다.
  - 마지막 조회까지 성공·실패를 판별하지 못하면 AP-PAY-007로 넘긴다.
  - 이력 조회는 조회 전용이므로 반복 호출해도 결제를 만들지 않는다. 판별 기준은 (구독, 결제일, 금액)과 사전 건수 스냅샷의 증가 여부다.
- **AP-PAY-007** 120초 후 payment만 REVIEW_REQUIRED로 바꾸고 재승인하지 않는다.
  - 같은 건의 listing과 agent는 `PAYMENT_PENDING`으로 유지하고 관리자 확인 전까지 매물을 보류한다. 새 기관거래고유번호로도 승인을 재전송하지 않는다.
- **AP-PAY-008** 승인 후 로컬 확정 실패는 확정 재시도 후에만 구매자 계좌 환불 이체 보상을 수행한다.
  - 복구 작업은 먼저 주문 완성을 재시도한다. 끝내 완성할 수 없을 때만 결제 전액을 구매자 인증 계좌로 환불 이체하고 매물을 재공개한다.
  - 이 보상 환불은 주문이 없으므로 `refund.order_id`가 NULL이며 원 `payment`를 참조한다. 카드 거래 취소는 사용하지 않는다.
- **AP-PAY-009** institution transaction ID·내부 provider request ID·scoped idempotency tuple과 order의 listing/payment 및 non-null agent가 유일하다.
  - 멱등 범위는 (인증 사용자, 메서드, 경로, 리소스)다. 요청 지문과 원 응답을 저장해 같은 payload는 원 응답을 재생하고, 다른 payload는 멱등키 재사용 충돌로 거부한다. 재생은 version·상태 검사보다 앞선다.
  - 하나의 에이전트에는 성공 주문이 최대 하나다. HTTP 재요청은 기존 결제 상태를 반환하고 새 결제를 만들지 않는다.
- **AP-PAY-010** 수동·가격제안 구매는 일반 카드 결제, 자동구매는 정기결제 즉시 결제를 사용한다.
  - 세 경로는 승인 후 공통 `payment`·`order` 흐름으로 합류한다.
- **AP-REC-001** 관리자 대사는 REVIEW_REQUIRED를 정상 성공 전이 또는 정상 실패 전이로 해소한다.
  - 성공 판정은 AP-PAY-003과 같은 결과를, 실패 판정은 AP-PAY-004와 같은 결과를 기록한다. 별도 관리자 전용 상태를 만들지 않는다.
  - `settlement`·`refund`의 `REVIEW_REQUIRED`도 같은 방식으로 `SUCCEEDED` 또는 `FAILED`로만 해소한다.
- **AP-REC-002** 서버 재시작은 REQUESTED와 UNKNOWN 결제의 대사를 새 승인 없이 이어받는다.
  - 시작 마커가 없는 `REQUESTED`는 승인 미호출이므로 마커를 만들고 승인을 한 번 호출할 수 있다. 마커가 있으면 이력 조회만 수행한다.
- **AP-REC-003** ACTIVE 에이전트는 만료시각 또는 공연 마지막 회차 시작시각 중 빠른 시각에 자동으로 EXPIRED가 되고, PAYMENT_PENDING 에이전트는 결제 결과를 확정한 뒤 종결한다.
  - 만료와 결제 선점이 충돌하면 `PAYMENT_PENDING`이 우선한다. 만료 스케줄러는 `PAYMENT_PENDING` 에이전트를 건드리지 않는다.

## 7. 알림 요구사항

- **AP-NOTIFY-001** 웹 알림을 DB에 먼저 저장하고, 커밋 이후에 SMS를 발송한다.
  - 알림 발송은 `afterCommit`에서만 수행한다. 롤백된 트랜잭션은 어떤 알림도 남기지 않는다.
  - 백그라운드 Web Push는 구현하지 않는다. SMS에는 로그인한 구매자만 조회할 수 있는 자동구매 주문 상세 URL을 넣는다.
- **AP-NOTIFY-002** SMS 발송 실패는 롤백을 유발하지 않고 payment·order 상태를 바꾸지 않는다.
  - SMS는 보조 알림이며 거래 상태의 원본이 아니다. 사용자는 웹 알림함에서 같은 내용을 확인한다.
  - 발신번호는 문자 발송 서비스에 사전 등록·인증하고 API 키는 서버에서만 관리한다.
- **AP-NOTIFY-003** 카드 결제 실패와 확인 대기 상태는 제공자 비밀값을 노출하지 않고 구매자에게 알린다.
  - 제공자 원문 payload, 카드번호 전체, CVC, 기관 인증정보, 내부 정기결제 식별자는 사용자 노출 응답과 알림 본문에 넣지 않는다.
  - 알림은 사용자가 취할 행동만 담는다. 실패는 재등록 안내, 확인 대기는 관리자 확인 중 안내다.

## 8. 정산·환불 연계 요구사항

- **AP-ORDER-001** 카드 승인금은 구매확정 또는 자동확정 전까지 논리적 에스크로로 보유하며 판매자에게 정산하지 않는다.
  - `TICKET_SENT`는 판매자의 이행 표시일 뿐 구매확정이 아니다. 구매자는 결제 후 단순 변심으로 취소할 수 없고, 자동구매에도 같은 규칙을 적용한다.
- **AP-ORDER-002** 구매자 구매확정은 order CONFIRMED와 settlement REQUESTED를 한 트랜잭션으로 기록한다.
  - 정산액은 상품금액과 배송비 전액이며 플랫폼 수수료는 0원이다.
- **AP-ORDER-003** 자동확정은 공연 시작 24시간 후에 일어나며 분쟁이 접수되면 중단한다.
  - 거래방식과 판매자의 발송·전달 표시 시각은 자동확정 시각을 바꾸지 않는다. 자동확정 후에는 에스크로 분쟁·환불을 허용하지 않는다.
- **AP-ORDER-004** 정산 이체는 판매자의 1원 인증 완료 계좌로 총액을 보내며 DB 트랜잭션 밖에서 실행한다.
  - 이체 실패는 주문의 `CONFIRMED`를 되돌리지 않는다. 재시도는 AP-ORDER-008에 따라 새 `PREPARED` financial_operation으로만 수행하며, 촉발 주체는 실패 원인에 따라 갈린다. 상대 계좌측 원인은 판매자의 계좌 수정이 촉발하고, 플랫폼측 원인(`A1014` 잔액 부족, `A1016`·`A1017` 한도 초과)은 정산·환불 복구 서비스가 `FAILED`를 스캔해 백오프로 자동 재시도한다.
- **AP-ORDER-005** 판매자는 티켓 전송 전 PAID에서만 취소할 수 있고, 취소는 refund REQUESTED와 order REFUND_PENDING을 만든다.
  - 배송비를 포함한 결제 전액을 구매자 인증 계좌로 환불 이체하고 판매자 신뢰도에 불이익을 준다.
- **AP-ORDER-006** 허위 연석 분쟁이 구매자 승소로 확정되면 1·2·3회 위반에 각각 판매 7일 정지·30일 정지·영구 정지를 적용하고 AVAILABLE 매물을 SUSPENDED_BY_POLICY로 바꾼다. 진행 중 주문과 이미 예약된 가격제안은 취소하지 않는다. 별도 벌금·보증금·지갑 차감·추가 금전 공제는 없으며 trust_score도 직접 차감하지 않는다. 임시 정지 종료 후 판매자가 기존 매물을 직접 재활성화한다.
  - 관리자 판정에서 구매자가 승소하면 주문을 `REFUND_PENDING`으로 바꾸고 `refund(REQUESTED)`를 만드는 한 트랜잭션을 수행한 뒤 외부 금융망을 호출한다. 상품금액과 배송비를 전액 환불하고 판매자에게 정산하지 않는다.
  - 구매자는 자동확정 전에 고정 사유 하나, 필수 설명, 이미지 증빙(분쟁당 최대 3장, 장당 5MB)을 제출한다. 관리자는 `BUYER_WON` 또는 `SELLER_WON` 하나만 선택한다. `SELLER_WON`은 주문을 `CONFIRMED`로 바꾸고 판매자에게 전액 정산한다. 부분환불과 분쟁 상담은 만들지 않는다.
  - 판매 제한 중에도 구매, 기존 주문 이행, 채팅, 분쟁 대응은 가능하지만 신규 매물 등록과 기존 매물 활성화는 할 수 없다. `SUSPENDED_BY_POLICY` 매물은 에이전트 매칭에서 제외한다. 재활성화된 매물은 AP-MATCH-001에 따라 즉시 매칭한다.
  - 위반 횟수와 판매 제한 상태는 `seller_violation`과 `user.seller_status`·`sell_suspended_until`에 기록한다. 각 위반 기록은 근거 분쟁과 관리자 판정자를 참조해 감사 가능하게 남긴다. `sell_suspended_until`은 임시 정지에만 존재한다.
- **AP-ORDER-007** 환불 이체 성공은 원인에 따라 주문을 CANCELLED 또는 REFUNDED로 종결한다.
  - 판매자 취소 원인은 `CANCELLED`, 관리자 구매자 승소 원인은 `REFUNDED`다. 이체 성공 전에는 주문을 종결 상태로 표시하지 않는다.
  - 환불이 완료되면 같은 트랜잭션에서 원 `payment`를 `CANCELLED`로 기록해 결제가 상쇄되었음을 남긴다.
  - 구매자 인증 계좌가 없으면 환불을 `REQUESTED`로 보류하고 계좌 연결을 안내하며, 1원 인증이 끝나는 즉시 이체를 실행한다.
- **AP-ORDER-008** 정산과 환불은 외부 호출 한 번 전에 durable 시작 마커를 커밋하고, 이후의 UNKNOWN 복구는 이력 조회만 사용하며 판별 불가 시 REVIEW_REQUIRED가 될 수 있다.
  - 마커는 내부 요청 ID, 원 호출 기관거래고유번호, 요청 시작 시각을 담는다. 마커가 존재하면 그 작업에 대해 두 번째 이체를 발행하지 않는다.
  - 두 번째 이체 금지는 `UNKNOWN` 복구에만 적용한다. 명확히 `FAILED`로 확정된 이체는 재시도할 수 있으며, 상대 계좌측 원인은 상대방의 계좌 수정이, 플랫폼측 원인(`A1014`·`A1016`·`A1017`)은 정산·환불 복구 서비스의 백오프 스캔이 촉발한다. 어느 쪽이든 반드시 새 `PREPARED` financial_operation을 만들고 새 기관거래고유번호와 자체 시작 마커를 커밋한 뒤 호출한다. 원래의 `FAILED` 작업은 어떤 경우에도 재전송하지 않는다.
  - 정산과 환불은 모두 플랫폼 정산 계좌에서 나가는 계좌 이체다. 내부 `provider_request_id`를 이체 요약 텍스트에 기록하고, 응답 유실 시 플랫폼 계좌 거래 내역 기간 조회에서 그 값으로 원거래를 찾는다.
  - 계속 판별할 수 없으면 `REVIEW_REQUIRED`로 전환하고 관리자가 `SUCCEEDED` 또는 `FAILED`로 해소한다.

## 9. 비기능 요구사항

### 9.1 구현 제약

- 6주 SSAFY 팀 데모 규모이며 스택은 Spring Boot, JPA, MySQL, React다. Redis, Kafka, 별도 배치 서버, GETIT 지갑은 도입하지 않는다.
- 자동구매는 SSAFY 금융망 정기결제 등록과 즉시 결제를 사용한다. 카드번호 전체와 CVC는 저장하지 않는다.
- 외부 금융망 호출은 DB 트랜잭션 밖에서 수행하고 요청마다 새 기관거래고유번호를 채번한다.
- 에이전트는 데이터 한 줄이며 스레드·스케줄러·큐를 에이전트마다 두지 않는다. 실행 주체는 서버 코드 한 군데다.
- 인덱스 대상 스칼라 조건은 타입 컬럼(`performance_id`, `session_id`, `max_unit_price`, `quantity`, `payment_method_id`, `seat_type`, `max_front_number`, `adjacent_only`, `min_seller_trust_score`, `expires_at`, `status`, `created_at`, `version`)이고 `seat_grades`·`floors`·`delivery_methods`만 JSON 배열이다.
- 기본키는 `BIGINT` auto-increment이고 외부·멱등 식별자만 `VARCHAR`다.

### 9.2 API 규약

- 인증은 `Authorization: Bearer <access-token>`이다. `USER`는 본인 리소스만, `ADMIN`은 대사·분쟁 판정 엔드포인트에 접근한다.
- 페이지네이션은 커서 기반이며 기본 20, 최대 100이다.
- 변경 요청은 정수 `version`을 쓴다. 불일치는 HTTP 409 `VERSION_CONFLICT`이고 성공 시 `version`이 증가한다. 새 행은 version 0으로 시작한다.
- 결제수단·에이전트·주문·분쟁 변경은 `version`을 요구하고, settlement 또는 refund를 만드는 명령은 `version`과 `Idempotency-Key`를 함께 요구한다.
- 오류 상태는 400 형식 오류, 401 미인증, 403 권한 없음, 404 부재, 409 상태·version·멱등 충돌, 422 도메인 검증 실패, 429 제한 초과, 5xx 서버·제공자 실패다.
- 제공자 원문 payload, 카드번호 전체, CVC, 기관 인증정보, 내부 정기결제 식별자는 사용자 응답에 나타나지 않는다.

### 9.3 검증 요구사항

- **AP-TEST-001** MySQL 동시성 테스트로 매물당 주문 하나, 에이전트당 성공 주문 하나를 증명한다.
  - MySQL 잠금 동작은 H2로 대체하지 않고 Testcontainers MySQL로 검증한다. 기관거래고유번호 유일성과 결제 실패 후 다음 후보 매칭도 같은 계층에서 검증한다.
- **AP-TEST-002** 계약 테스트 더블이 성공·명확한 실패·타임아웃·응답 유실·지연 확정·잘못된 응답을 모두 재현한다.
  - 실제 SSAFY 금융망은 소수의 수동 샌드박스 시나리오로 요청·응답 필드와 임의 금액 즉시 결제 지원 여부를 확인한다.
- **AP-TEST-003** 재시작 복구와 환불 이체 보상을 검증한다.
  - 선점 직후와 카드 승인 직후 서버가 종료되는 상황을 만들고, 재시작 후 `REQUESTED`·`UNKNOWN` 복구가 새 승인을 발행하지 않음을 확인한다. 복구 불가 승인 건은 구매자 계좌 환불 이체 보상으로 끝나는지 확인한다.
- **AP-TEST-004** 커밋 이후 SMS 발송 실패가 거래 결과를 바꾸지 않음을 검증한다.
  - 웹 알림 저장은 커밋 안에, SMS 발송은 커밋 밖에 있음을 확인한다.

## 10. 인수 조건

매니페스트의 모든 ID에 `AC-<ID>` 한 행이 대응한다. 각 행은 기대 DB 상태, 외부 호출 횟수, 알림 결과, 승인 결과를 함께 명시한다. "승인 결과"는 카드 승인 또는 해당 요구사항이 사용하는 외부 금융 동작의 결과를 뜻한다.

### 10.1 등록·수정·종료

| ID | Given | When | Then (DB 상태) | 외부 호출 수 | 알림 결과 | 승인 결과 |
|---|---|---|---|---|---|---|
| AC-AP-REG-001 | ACTIVE 결제수단을 가진 구매자 | 공연·장당 최대가격·매수·만료시각·카드를 지정해 등록 | agent 1건 ACTIVE, version 0, 필수값 누락 요청은 422이고 agent 미생성 | 0 | 알림 없음 | 카드 승인 호출 없음 |
| AC-AP-REG-002 | 한도가 소진된 ACTIVE 카드 | 에이전트 등록 | agent ACTIVE 생성, 한도 조회 기록 없음, payment 미생성 | 0 | 알림 없음 | 카드 승인 호출 없음, 한도 판단은 체결 시각으로 미룸 |
| AC-AP-REG-003 | 마지막 회차가 3시간 뒤 시작하는 공연 | 만료시각을 24시간 뒤로 지정해 등록 | 422 도메인 검증 실패, agent 미생성, 3시간 이내 값은 정상 생성 | 0 | 알림 없음 | 카드 승인 호출 없음 |
| AC-AP-REG-004 | created_at이 10분 전인 ACTIVE 에이전트와 더 늦게 등록된 다른 에이전트 | 최대가격을 수정하거나 만료시각을 연장 | agent created_at이 현재로, version이 1 증가, 매칭 우선순위는 늦게 등록된 에이전트가 앞섬 | 0 | 알림 없음 | 카드 승인 호출 없음 |
| AC-AP-REG-005 | PAYMENT_PENDING 에이전트와 EXPIRED 에이전트 | 수정·연장·취소를 각각 요청 | 모두 409 상태 충돌, agent status와 version 불변, payment 불변 | 0 | 알림 없음 | 카드 승인 호출 없음 |
| AC-AP-REG-006 | EXPIRED 에이전트를 가진 구매자 | 일시정지를 시도하고 만료 후 24시간 대기 | 일시정지 엔드포인트 부재로 404, EXPIRED 유지, 자동 연장·자동 재생성으로 만들어진 agent 0건 | 0 | 알림 없음 | 카드 승인 호출 없음 |
| AC-AP-REG-007 | PAYMENT_FAILED 에이전트와 ACTIVE 카드 | 같은 조건으로 재생성 요청 | 새 agent가 새 id·현재 created_at·version 0·ACTIVE로 생성, 원본은 PAYMENT_FAILED 유지, 카드가 REVOKED면 409 상태 충돌이고 미생성 | 0 | 알림 없음 | 카드 승인 호출 없음 |
| AC-AP-REG-008 | 같은 카드를 참조하는 ACTIVE 에이전트 1건과 PAYMENT_PENDING 에이전트 1건 | 구매자가 결제수단 해지 요청 | financial_operation PREPARED 후 STARTED 커밋, payment_method REVOKED, ACTIVE agent PAYMENT_METHOD_INVALID, PAYMENT_PENDING agent는 결제 확정 후 종결 | 정기결제 취소 1회, 응답 유실 시 원 작업을 parent_operation_id로 참조하는 새 PREPARED SUBSCRIPTION_CANCEL 작업으로 재호출 최대 1회(E4037로 기해지 판별) + 필요 시 구독 목록 조회 | 해지 웹 알림 저장 후 SMS 발송 | 해지 성공, 재호출은 기해지 확인으로만 귀결되고 새 해지 효과 없음 |

### 10.2 매칭

| ID | Given | When | Then (DB 상태) | 외부 호출 수 | 알림 결과 | 승인 결과 |
|---|---|---|---|---|---|---|
| AC-AP-MATCH-001 | 조건이 맞는 ACTIVE 에이전트 1건 | 매물 등록, 예약 만료, 더치 하락, 에이전트 활성화 트리거를 각각 발생시키고 한 트리거의 이벤트 처리를 강제로 누락시킴 | 각 트리거에서 매칭 1회 실행, 누락된 이벤트는 복구 스캔에서 동일 결과, order는 매물당 1건 | 체결 건마다 카드 승인 1회 | 체결 1건당 알림 1건 | 승인 성공 |
| AC-AP-MATCH-002 | 같은 매물에 맞는 에이전트 A(먼저 등록)와 B | 매물이 AVAILABLE로 등록됨 | A가 PAYMENT_PENDING→DONE, B는 ACTIVE 유지, order.agent_id = A | 카드 승인 1회 | A에게만 알림, B에게 알림 없음 | A의 승인 성공 |
| AC-AP-MATCH-003 | 조건에 맞는 오래된 매물 L1과 새 매물 L2, 그리고 L1에 맞는 더 오래된 다른 에이전트 X | 새 에이전트 Y가 ACTIVE가 됨 | L1을 먼저 검사하고 그 매물에서 우선순위 재적용으로 X가 체결, Y는 ACTIVE 유지, L2는 AVAILABLE | 카드 승인 1회 | X에게만 알림 | X의 승인 성공 |
| AC-AP-MATCH-004 | 매수 2·최대가격 90,000원 조건 에이전트 | 매수 3 매물과 최대가격 초과 매물이 각각 등록됨 | SQL 후보 0건, agent ACTIVE 유지, listing AVAILABLE 유지, payment 미생성 | 0 | 알림 없음 | 카드 승인 호출 없음 |
| AC-AP-MATCH-005 | RESERVED 2매 연석 조건 에이전트, 판매자 최소평점 4.0 조건 | 같은 회차·층·구역·열에 좌석번호 5와 7이고 seller_attested_adjacent = true인 매물, 그리고 attested = false 매물이 등록됨 | 번호가 비연속이어도 attested 매물이 체결되어 SOLD, attested = false 매물과 평점 미달 매물은 AVAILABLE 유지, 거래방식 교집합에서 PIN이 선택되면 배송비 0원 | 체결 건에 카드 승인 1회 | 체결 건만 알림 | 승인 성공 |
| AC-AP-MATCH-006 | 층 조건이 [] 이고 좌석유형이 NULL인 에이전트, 층 조건이 [1]인 다른 에이전트 | floor가 NULL인 매물이 등록됨 | 조건이 빈 에이전트는 통과해 체결, 층을 요구한 에이전트는 불일치로 ACTIVE 유지 | 카드 승인 1회 | 체결 에이전트만 알림 | 승인 성공 |
| AC-AP-MATCH-007 | 매수 2 조건 에이전트 | 매수 3 매물이 등록되고 부분 구매를 시도 | 후보 제외로 listing AVAILABLE, agent ACTIVE, 부분 구매는 기능 자체가 없으므로 404, order 0건 | 0 | 알림 없음 | 카드 승인 호출 없음 |
| AC-AP-MATCH-008 | 같은 매물을 노리는 구매자 두 명의 수동 구매와 매물 등록·수정 트리거 자동 매칭이 동시 도착 | 두 경로가 같은 매물 행 잠금을 경합 | 등록·수정 트랜잭션이 매물 행 잠금을 보유한 채 매칭을 실행하므로 그 경쟁에서는 자동 매칭이 승리하고, 그 외 일반 동시 경쟁은 먼저 매물 행 잠금을 잡은 경로만 체결, listing은 1회만 PAYMENT_PENDING, order 1건, 진 쪽은 바뀐 상태를 확인한 뒤 종료하고 수동 구매자는 409 충돌 응답 | 승리한 경로만 카드 승인 1회 | 체결자 1명만 알림 | 승인 성공 1건, 중복 승인 0건 |
| AC-AP-MATCH-009 | 시작가 100,000원·하락폭 10,000원·간격 10분인 더치 매물 | 두 번째 하락 직후 매칭이 체결되고 이후 가격이 더 하락 | payment.unit_price와 order.price가 체결 시각 계산값 80,000원으로 고정, 이후 하락에도 불변, 총액은 단가×매수+배송비 | 카드 승인 1회, 금액은 스냅샷 총액 | 체결 알림 1건 | 스냅샷 금액으로 승인 성공 |

### 10.3 카드 결제·복구

| ID | Given | When | Then (DB 상태) | 외부 호출 수 | 알림 결과 | 승인 결과 |
|---|---|---|---|---|---|---|
| AC-AP-PAY-001 | AVAILABLE 매물과 ACTIVE 에이전트가 상세 매칭까지 통과 | 선점 트랜잭션 커밋 | listing PAYMENT_PENDING, agent PAYMENT_PENDING, payment REQUESTED 1건, 단가·매수·거래방식·배송비·총액 스냅샷 저장 | 0 (선점 트랜잭션 안에서는 외부 호출 없음) | 알림 없음 | 승인 아직 호출되지 않음 |
| AC-AP-PAY-002 | 선점이 커밋된 payment REQUESTED | 승인 직전 마커 커밋 후 프로세스가 죽고 재시작 | financial_operation STARTED와 provider_request_id·기관거래고유번호·시작 시각·사전 이력 건수 스냅샷이 남고 payment는 REQUESTED 또는 UNKNOWN | 승인 1회 이하, 재시작 후에는 이력 조회만 | 확정 전 알림 없음 | 승인 재전송 0회 |
| AC-AP-PAY-003 | 승인 성공 응답을 받은 payment | 결과 트랜잭션 커밋 | payment SUCCEEDED, order PAID, listing SOLD, agent DONE이 한 트랜잭션에 원자적으로 기록 | 카드 승인 1회 | 웹 알림 저장 후 커밋 뒤 SMS 발송 | 승인 성공 |
| AC-AP-PAY-004 | 한도 초과로 명확히 거절된 승인 | 결과 트랜잭션 커밋 후 다음 후보 매칭 | payment FAILED, listing AVAILABLE, agent PAYMENT_FAILED, 다음 후보 에이전트로 매칭 재실행, order 0건 | 실패 승인 1회, 다른 카드 재시도 0회 | 실패 알림 1건 | 승인 명확한 실패 |
| AC-AP-PAY-005 | 승인 호출이 타임아웃 또는 형식 오류 응답 | 결과 트랜잭션 커밋 | payment UNKNOWN, listing PAYMENT_PENDING 유지, agent PAYMENT_PENDING 유지, order 0건, 매물 재판매 차단 | 승인 1회 | 확정 전 알림 없음 | 승인 결과 미확정 |
| AC-AP-PAY-006 | 자동구매 경로(agent_id non-null)의 payment UNKNOWN 1건과 수동 경로(agent_id NULL)의 payment UNKNOWN 1건 | 대사 스케줄러가 동작 | 자동구매 건만 5·15·30·60·120초 시점에 이력 조회하고 성공 판별 시 AP-PAY-003 결과, 실패 판별 시 AP-PAY-004 결과. 수동 건은 폴링 대상이 아니며 이미 REVIEW_REQUIRED로 전이되어 있고 listing은 PAYMENT_PENDING 유지 | 자동구매 건 이력 조회 최대 5회, 수동 건 이력 조회 0회, 두 건 모두 승인 0회 | 확정 시점에 알림 1건 | 자동구매는 이력 조회로 확정, 수동은 관리자 대사로 확정 |
| AC-AP-PAY-007 | 120초 시점 조회까지 판별 불가한 UNKNOWN | 마지막 조회 후 상태 전이 | payment REVIEW_REQUIRED, listing PAYMENT_PENDING 유지, agent PAYMENT_PENDING 유지, order 0건 | 이력 조회 5회, 승인 0회 | 확인 대기 알림 1건 | 재승인 없음 |
| AC-AP-PAY-008 | 승인 성공 후 결과 트랜잭션이 계속 실패 | 복구 작업이 확정을 재시도하고 끝내 실패 | 확정 재시도 성공 시 AP-PAY-003 결과, 최종 실패 시 refund REQUESTED(order_id NULL, payment 참조) 생성 후 이체 성공 시 같은 트랜잭션에서 payment CANCELLED·listing AVAILABLE·agent PAYMENT_PENDING → PAYMENT_FAILED | 확정 재시도에 외부 호출 0회, 보상 환불 이체 1회, 카드 취소 0회 | 보상 환불 알림 1건 | 승인은 성공 상태로 유지되고 계좌 이체로 상쇄 |
| AC-AP-PAY-009 | 성공한 자동구매 주문 1건 | 같은 payload로 같은 Idempotency-Key 재요청, 다른 payload로 같은 키 재요청, 같은 매물·에이전트에 두 번째 주문 시도 | 같은 payload는 원 응답 재생, 다른 payload는 409 IDEMPOTENCY_KEY_REUSED, 매물·payment·non-null agent 유일 제약으로 두 번째 order 실패, order 총 1건 | 재요청에 외부 호출 0회 | 재요청으로 추가 알림 없음 | 추가 승인 0회 |
| AC-AP-PAY-010 | 같은 매물에 대한 자동구매 경로와 수동 구매 경로 | 각각 결제 실행 | 자동구매는 정기결제 즉시 결제 식별자로, 수동·가격제안은 일반 카드 결제 거래고유번호로 payment 기록, 두 경로 모두 order PAID로 합류 | 경로별 승인 1회 | 경로별 알림 1건 | 두 경로 모두 승인 성공 |
| AC-AP-REC-001 | payment REVIEW_REQUIRED 1건 | 관리자가 이력 근거로 성공 또는 실패로 판정 | 성공 판정은 payment SUCCEEDED·order PAID·listing SOLD·agent DONE, 실패 판정은 payment FAILED·listing AVAILABLE·agent PAYMENT_FAILED, 관리자 전용 상태 신설 없음 | 조회 호출만, 승인 0회 | 판정 결과 알림 1건 | 재승인 없이 확정 |
| AC-AP-REC-002 | 마커 없는 REQUESTED 1건과 마커 있는 UNKNOWN 1건 | 서버 재시작 후 복구 실행 | 마커 없는 건은 마커 생성 후 승인 1회 진행, 마커 있는 건은 이력 조회로만 확정, 중복 payment 0건 | 마커 없는 건 승인 1회, 마커 있는 건 승인 0회 | 확정된 건만 알림 | 이중 승인 0회 |
| AC-AP-REC-003 | 만료시각이 지난 ACTIVE 에이전트와 만료시각이 지난 PAYMENT_PENDING 에이전트 | 만료 스케줄러 동작 | ACTIVE는 EXPIRED, PAYMENT_PENDING은 상태 유지 후 결제 확정 시점에 DONE 또는 PAYMENT_FAILED로 종결 | 만료 처리에 외부 호출 0회 | 만료 알림은 EXPIRED 건만 | 진행 중 승인은 그대로 확정 |

### 10.4 알림

| ID | Given | When | Then (DB 상태) | 외부 호출 수 | 알림 결과 | 승인 결과 |
|---|---|---|---|---|---|---|
| AC-AP-NOTIFY-001 | 승인 성공 후 결과 트랜잭션 | 커밋과 알림 발송 | notification 행이 결과 트랜잭션 안에 저장되고 SMS는 afterCommit에서 발송, 롤백된 트랜잭션은 notification 0건 | SMS 발송 1회, 카드 승인 1회 | 웹 알림 저장 성공 후 SMS 발송 | 승인 성공 |
| AC-AP-NOTIFY-002 | 커밋 완료된 성공 주문 | SMS 제공자가 오류를 반환 | payment SUCCEEDED·order PAID·listing SOLD·agent DONE 유지, 롤백 없음, notification 행 유지 | SMS 발송 1회 실패, 재승인 0회 | 웹 알림함에서 동일 내용 확인 가능 | 승인 결과 불변 |
| AC-AP-NOTIFY-003 | payment FAILED 1건과 payment REVIEW_REQUIRED 1건 | 각 상태 알림 발송 | notification 본문에 제공자 원문·카드번호·CVC·기관 인증정보·정기결제 식별자가 없고 상태와 다음 행동만 포함 | 상태별 SMS 1회 | 실패는 재등록 안내, 확인 대기는 관리자 확인 중 안내 | 승인 결과는 알림으로 바뀌지 않음 |

### 10.5 정산·환불 연계

| ID | Given | When | Then (DB 상태) | 외부 호출 수 | 알림 결과 | 승인 결과 |
|---|---|---|---|---|---|---|
| AC-AP-ORDER-001 | order PAID인 자동구매 주문 | 판매자가 TICKET_SENT로 표시하고 구매확정 전까지 대기 | order TICKET_SENT, settlement 0건, 판매자 계좌 입금 없음, 구매자 단순 변심 취소는 기능 자체가 없으므로 404 | 정산 이체 0회 | 발송 알림 1건 | 카드 승인금은 에스크로 보유 |
| AC-AP-ORDER-002 | order PAID 또는 TICKET_SENT | 구매자가 구매확정 | 한 트랜잭션에서 order CONFIRMED와 settlement REQUESTED 생성, 정산액은 상품금액과 배송비 전액, 수수료 0원 | 트랜잭션 안 외부 호출 0회 | 구매확정 알림 1건 | 승인금이 정산 대상으로 확정 |
| AC-AP-ORDER-003 | 공연 시작 후 24시간이 지난 order PAID, order TICKET_SENT, DISPUTED 주문 | 자동확정 스케줄러 동작 | PAID와 TICKET_SENT는 모두 CONFIRMED와 settlement REQUESTED, DISPUTED는 상태 유지와 settlement 0건, 발송 표시 시각은 자동확정 시각에 영향 없음 | 트랜잭션 안 외부 호출 0회 | 자동확정 알림 1건 | 승인금이 정산 대상으로 확정 |
| AC-AP-ORDER-004 | settlement REQUESTED와 인증 완료된 판매자 계좌 | 커밋 후 정산 이체 실행, 이후 실패 케이스 재시도 | 성공 시 settlement SUCCEEDED, 실패 시 settlement FAILED이고 order CONFIRMED 유지, 계좌 수정 후 같은 정산 건을 새 PREPARED financial_operation과 새 기관거래고유번호로 재시도 가능 | 최초 계좌 이체 1회, 재시도 시 새 작업으로 1회, 모두 DB 트랜잭션 밖 | 정산 결과 알림 1건 | 총액 이체 성공 또는 실패 |
| AC-AP-ORDER-005 | order PAID이고 티켓 미전송 | 판매자가 취소 | 한 트랜잭션에서 order REFUND_PENDING과 refund REQUESTED 생성, TICKET_SENT 이후 취소 요청은 409, 환불액은 배송비 포함 결제 전액 | 트랜잭션 안 외부 호출 0회 | 취소 알림 1건 | 카드 취소 0회, 계좌 이체로 처리 예정 |
| AC-AP-ORDER-006 | 허위 연석 사유 분쟁이 OPEN이고 판매자 위반 이력 1회 | 관리자가 BUYER_WON으로 판정 | order REFUND_PENDING과 refund REQUESTED 생성, seller_violation sequence_no 2와 seller_status TEMPORARILY_SUSPENDED·sell_suspended_until 30일 기록, AVAILABLE 매물 SUSPENDED_BY_POLICY, 진행 중 주문과 예약된 가격제안 유지, trust_score 직접 차감 없음 | 트랜잭션 안 외부 호출 0회 | 판정 알림을 구매자와 판매자에게 각 1건 | 판매자 정산 0회, 환불 이체 예정 |
| AC-AP-ORDER-007 | 판매자 취소 원인 refund와 구매자 승소 원인 refund | 각 환불 이체가 성공 | 판매자 취소 건은 order CANCELLED, 구매자 승소 건은 order REFUNDED, 두 건 모두 refund SUCCEEDED와 원 payment CANCELLED를 같은 트랜잭션에 기록, 인증 계좌가 없으면 refund REQUESTED 보류 | 건당 계좌 이체 1회 | 환불 완료 알림 1건, 계좌 미연결 시 연결 안내 알림 | 카드 취소 0회 |
| AC-AP-ORDER-008 | refund 또는 settlement 이체 응답이 유실된 UNKNOWN 건과 명확히 FAILED로 확정된 건 | 재시작 후 복구 실행, FAILED 건은 계좌 수정 후 재시도 | UNKNOWN 건은 시작 마커로 두 번째 이체를 발행하지 않고 거래 내역에서 provider_request_id 요약으로 대사해 SUCCEEDED 또는 FAILED, 계속 판별 불가면 REVIEW_REQUIRED, FAILED 건은 원 작업을 재전송하지 않고 새 PREPARED financial_operation과 새 기관거래고유번호로만 재시도 | UNKNOWN 건은 이체 1회 후 거래 내역 조회만, FAILED 재시도는 새 작업으로 이체 1회 | 확정 시점에 알림 1건 | 같은 작업의 이체 중복 0회 |

### 10.6 검증

| ID | Given | When | Then (DB 상태) | 외부 호출 수 | 알림 결과 | 승인 결과 |
|---|---|---|---|---|---|---|
| AC-AP-TEST-001 | Testcontainers MySQL, 같은 매물을 노리는 동시 매칭 스레드 여러 개와 서로 다른 두 매물이 같은 에이전트를 동시에 선택하는 시나리오 | 동시성 테스트 실행 | 매물당 order 1건, 에이전트당 성공 order 1건, 두 번째 선점은 조건부 갱신 0행으로 건너뜀, 기관거래고유번호 유일 | 체결된 건 수와 같은 승인 호출 수, 초과 0회 | 체결 건만 알림 | 이중 승인 0회 |
| AC-AP-TEST-002 | 가짜 금융망 계약 더블 | 성공·명확한 실패·타임아웃·응답 유실·지연 확정·잘못된 응답 시나리오를 각각 실행 | 각 시나리오가 AP-PAY-003부터 AP-PAY-007까지의 기대 상태와 정확히 일치 | 시나리오별 승인 1회, 이력 조회는 규정 횟수 | 시나리오별 기대 알림 | 시나리오별 기대 승인 결과 |
| AC-AP-TEST-003 | 선점 직후와 승인 직후 종료되는 서버 | 재시작 복구와 복구 불가 승인 건 처리 | REQUESTED와 UNKNOWN이 새 승인 없이 확정, 복구 불가 건은 refund REQUESTED(order_id NULL)에서 SUCCEEDED와 payment CANCELLED로 종결 | 재시작 후 승인 0회, 보상 이체 1회 | 확정과 보상 환불 알림 | 이중 승인 0회 |
| AC-AP-TEST-004 | 커밋된 성공 주문과 실패하도록 설정한 SMS 더블 | 커밋 후 SMS 발송 | payment·order·listing·agent 상태가 모두 불변, notification 행 유지, 롤백 0회 | SMS 1회 실패 | 웹 알림으로 동일 내용 확인 | 승인 결과 불변 |

## 11. 추적성 매트릭스

Task 1–5 산출물의 교차 정합 결과다. 각 `AP-*` 요구사항은 아래 표에 `TRACE-AP-*` 행 하나로 정확히 한 번 등장한다. 첫 열의 `TRACE-` 접두사는 §1.3 매니페스트 행·§10 인수 조건 행과 기계적으로 구분하기 위한 것이다.

정본 관계는 다음과 같다. 규범 문장은 이 문서, 엔터티·컬럼·제약·전이표는 `docs/erd/getit-erd.md`, 메서드·경로·필드명·오류코드는 `docs/api/automatic-purchase-api.md`, 상호작용과 트랜잭션 경계는 `docs/sequences/automatic-purchase-sequences.md`가 정본이다.

### 11.1 요구사항 → ERD · API · 시퀀스 · 인수 조건

`API 또는 내부 트리거` 열의 숫자는 API 명세 §6.1의 엔드포인트 번호이고, `내부:` 뒤의 이름은 §6.2의 내부 트리거다. **외부 금융 호출을 포함하는 요구사항의 행은 도메인 엔터티와 `financial_operation`을 함께 적고, `PREPARED`/`STARTED`/복구를 보이는 시퀀스를 가리킨다.**

| Requirement | ERD entity/constraint | API or internal trigger | Sequence | Acceptance test |
|---|---|---|---|---|
| TRACE-AP-REG-001 | `agent`(필수 5종 컬럼 `payment_method_id`·`performance_id`·`max_unit_price`·`quantity`·`expires_at`, `status`, `version`), `payment_method.status`+`subscription_id`, §4.5 등록 검증 불변식, §5.2 `(신규) → ACTIVE` | 7 `POST /api/automatic-purchases`, 13 recreate, 2 `GET /api/payment-methods` | SEQ-01 | §10.1 AC-AP-REG-001 |
| TRACE-AP-REG-002 | `agent` 생성 트랜잭션에 한도 조회 컬럼·`financial_operation` 없음(§5.2 전이 불변식에 한도 항목 부재) | 7, 13. 제공자 호출 0회 | SEQ-01 | §10.1 AC-AP-REG-002 |
| TRACE-AP-REG-003 | `agent.expires_at`, `performance_session.starts_at`, §4.5 `expires_at <= min(now + 24h, 마지막 회차 시작시각)` | 7, 10 PATCH, 11 extend, 13 recreate / 내부: 에이전트 만료 | SEQ-01 | §10.1 AC-AP-REG-003 |
| TRACE-AP-REG-004 | `agent.created_at`(우선순위 축)·`version`, `ix_agent_candidate`, §5.2 `ACTIVE → ACTIVE` | 10 PATCH, 11 extend | SEQ-01, SEQ-05 | §10.1 AC-AP-REG-004 |
| TRACE-AP-REG-005 | `agent.status`의 종결·`PAYMENT_PENDING` 행에서 나가는 사용자 전이 부재(§5.2), `payment_method.revocation_requested_at` | 10, 11, 12 DELETE, 8, 9(조회만), 4 결제수단 해지의 지연 | SEQ-11, SEQ-12 | §10.1 AC-AP-REG-005 |
| TRACE-AP-REG-006 | 일시정지 상태가 `agent.status` 집합에 없음(요구사항 §3), 재생성은 새 행(§5.2 마지막 문단) | 11, 12, 13. 자동 연장·자동 재생성 내부 트리거 없음 | SEQ-05, SEQ-11 | §10.1 AC-AP-REG-006 |
| TRACE-AP-REG-007 | 새 `agent` 행(새 `id`·`created_at`·`version = 0`), 원본 종결 상태 불변, `payment_method` 선택 가능 불변식 | 13 recreate | SEQ-05 | §10.1 AC-AP-REG-007 |
| TRACE-AP-REG-008 | `payment_method`(`status`, `subscription_id`, `subscription_service_name`, `revocation_requested_at`) + `financial_operation`(`PAYMENT_METHOD`/`LINKED_ACCOUNT` 소유의 `SUBSCRIPTION_REGISTER`·`SUBSCRIPTION_UPDATE`·`SUBSCRIPTION_CANCEL`·`ACCOUNT_AUTH_OPEN`·`ACCOUNT_AUTH_CHECK`·`HISTORY_LOOKUP`, `parent_operation_id`, `provider_request_id`, `institution_tx_id`, `request_started_at`), `ix_agent_payment_method`, `ix_payment_method_revocation`, §5.2·§5.7·§5.8 | 1 등록, 2 목록 조회, 3 카드 교체, 4 해지, 5 계좌 연결, 6 1원 인증 / 내부: 지연 해지 마무리 | SEQ-01(PREPARED → STARTED와 조회 전용 복구), SEQ-12(해지 마커와 효과 멱등 재호출), SEQ-14(계좌 인증 마커) | §10.1 AC-AP-REG-008 |
| TRACE-AP-MATCH-001 | `ix_agent_candidate`, `ix_listing_recovery`, `ix_listing_reservation`, `ix_dutch_started`, §5.1 `AVAILABLE → PAYMENT_PENDING` | 7, 10, 11, 13, 15 / 내부: 더치 틱, AVAILABLE 복구 스캔, 예약 만료 처리 | SEQ-01, SEQ-02, SEQ-03 | §10.2 AC-AP-MATCH-001 |
| TRACE-AP-MATCH-002 | `ix_agent_candidate (status, performance_id, session_id, quantity, max_unit_price, created_at, id)` | 내부: 매물 등록·수정 트리거 매칭 | SEQ-02, SEQ-05 | §10.2 AC-AP-MATCH-002 |
| TRACE-AP-MATCH-003 | `ix_listing_recovery (status, created_at, id)` + `ix_agent_candidate` 재적용 | 7, 10, 11, 13 / 내부: 복구 스캔 | SEQ-01, SEQ-03 | §10.2 AC-AP-MATCH-003 |
| TRACE-AP-MATCH-004 | `ix_listing_match (session_id, status, quantity)`, `ix_agent_candidate`, `agent`의 타입 컬럼 | 내부: 모든 매칭 트리거의 SQL 후보 선별 | SEQ-01, SEQ-02 | §10.2 AC-AP-MATCH-004 |
| TRACE-AP-MATCH-005 | `listing.seat_type`·`seat_grade`·`floor`·`zone`·`row_no`·`seat_numbers`·`seller_attested_adjacent`·`delivery`, `agent`의 대응 조건, `user.trust_score`, §4.5 연석 불변식 | 7, 23 분쟁 제기, 24 분쟁 판정 / 내부: 상세 매칭 | SEQ-02, SEQ-15 | §10.2 AC-AP-MATCH-005 |
| TRACE-AP-MATCH-006 | `agent`의 세 JSON 배열 `NOT NULL DEFAULT '[]'`과 nullable 스칼라 조건, `listing`의 nullable 판매자 값 | 7, 10 / 내부: 상세 매칭 | SEQ-02 | §10.2 AC-AP-MATCH-006 |
| TRACE-AP-MATCH-007 | `agent.quantity` = `listing.quantity` 정확 일치(§3.6), `ix_listing_match`의 `quantity` 축 | 7, 14(`quantity` 파라미터 부재) / 내부: 상세 매칭 | SEQ-02 | §10.2 AC-AP-MATCH-007 |
| TRACE-AP-MATCH-008 | `listing` 행 잠금 대상 `status`, `agent.status` 조건부 갱신, `ux_order_listing`, `ux_payment_agent`, §5.1·§5.2 | 14, 15 / 내부: 매물 등록·수정 트리거 매칭 | SEQ-09, SEQ-10, SEQ-11 | §10.2 AC-AP-MATCH-008 |
| TRACE-AP-MATCH-009 | `listing_dutch`(`start_price`, `floor_price`, `step_amount`, `step_interval_min`, `started_at`), `payment.unit_price`·`total_amount`, `` `order`.price `` | 내부: 더치 틱, 체결 시각 단가 계산 | SEQ-03 | §10.2 AC-AP-MATCH-009 |
| TRACE-AP-PAY-001 | `payment`(`status = REQUESTED`, `unit_price`·`quantity`·`shipping_fee`·`total_amount` 스냅샷), `listing.status`·`agent.status`의 `PAYMENT_PENDING`, §5.3 `(신규) → REQUESTED` | 14, 15 / 내부: 매칭 선점 트랜잭션 | SEQ-01, SEQ-02, SEQ-04 | §10.3 AC-AP-PAY-001 |
| TRACE-AP-PAY-002 | `payment.provider_request_id`·`institution_tx_id`·`provider_request_started_at`·`provider_pay_date`·`history_count_snapshot` + `financial_operation`(`PAYMENT`/`CARD_AUTHORIZE` 원 작업과 사전 건수 `HISTORY_LOOKUP` 자식), `ux_payment_institution_tx`, `ux_payment_provider_request`, `ix_payment_method_open`, §5.8 | 3(직렬화 불변식 보호) / 내부: 승인 마커 커밋 | SEQ-04(원 작업 `PREPARED` → 자식 조회 → `STARTED` 직후 승인 1회, 이후 조회 전용 복구) | §10.3 AC-AP-PAY-002 |
| TRACE-AP-PAY-003 | `payment.status = SUCCEEDED`, `` `order` ``(`ux_order_payment`·`ux_order_listing`·`ux_order_agent`), `listing SOLD`, `agent DONE` + `financial_operation` `STARTED → SUCCEEDED` | 14, 16, 19 / 내부: 결과 트랜잭션 | SEQ-04(마커 전이 포함), SEQ-06, SEQ-07 | §10.3 AC-AP-PAY-003 |
| TRACE-AP-PAY-004 | `payment.status = FAILED`, `listing AVAILABLE`, `agent PAYMENT_FAILED` + `financial_operation` `STARTED → FAILED`, §5.1·§5.2·§5.3 | 13(실패 후 재등록), 14, 19 / 내부: 결과 트랜잭션과 다음 후보 매칭 | SEQ-05(마커 → 승인 → `FAILED`), SEQ-07 | §10.3 AC-AP-PAY-004 |
| TRACE-AP-PAY-005 | `payment.status = UNKNOWN`·`unknown_since`, `listing`·`agent`의 `PAYMENT_PENDING` 유지 + `financial_operation` `STARTED → UNKNOWN`, `ix_payment_recovery` | 9, 14, 15, 17 / 내부: 결과 트랜잭션 | SEQ-06(`STARTED → UNKNOWN`과 복구 진입) | §10.3 AC-AP-PAY-005 |
| TRACE-AP-PAY-006 | `payment.unknown_since`·`history_count_snapshot`·`provider_pay_date`, `ix_payment_recovery` + `financial_operation` `HISTORY_LOOKUP` 자식(`parent = CARD_AUTHORIZE`, 매 호출 새 `institution_tx_id`) | 내부: 결제 이력 조회 대사(자동구매 전용). 수동·제안은 폴링 0회 | SEQ-06(자식 작업 `PREPARED → STARTED`와 조회 전용 복구) | §10.3 AC-AP-PAY-006 |
| TRACE-AP-PAY-007 | `payment.status = REVIEW_REQUIRED`(listing·agent는 `PAYMENT_PENDING` 유지) + `financial_operation` `UNKNOWN → REVIEW_REQUIRED`, §5.3·§5.8 | 9, 17, 18 목록, 19 대사 / 내부: 결제 이력 조회 대사 | SEQ-07(재승인 0회와 관리자 해소) | §10.3 AC-AP-PAY-007 |
| TRACE-AP-PAY-008 | `refund`(`order_id` NULL, `payment_id` non-null, `cause = APPROVAL_COMPENSATION`, 마커 3종), `ux_refund_payment`, §4.5 보상 환불 불변식 + `financial_operation`(`REFUND`/`ACCOUNT_TRANSFER`) | 5, 6(보상 환불 수취 계좌), 26 대사 / 내부: 승인 후 확정 실패 복구 | SEQ-08(확정 재시도 → 보상 이체 마커 `PREPARED → STARTED` → 조회 전용 복구) | §10.3 AC-AP-PAY-008 |
| TRACE-AP-PAY-009 | `ux_payment_institution_tx`, `ux_payment_provider_request`, `ux_payment_agent`, `ux_order_payment`, `ux_order_listing`, `ux_order_agent`, `ux_idempotency_scope`, `idempotency_record` 전체 | 7, 13, 14, 15 / 내부: 멱등 레코드 정리 | SEQ-09, SEQ-10 | §10.3 AC-AP-PAY-009 |
| TRACE-AP-PAY-010 | `payment.payment_method_id`(자동구매) vs `provider_transaction_id`(일반 카드 결제)의 구분, 공통 `` `order` `` 합류 + `financial_operation`의 같은 `CARD_AUTHORIZE` 타입 | 14, 15 / 내부: 자동구매 승인 | SEQ-04(정기결제 즉시 결제), SEQ-09(일반 카드 결제) | §10.3 AC-AP-PAY-010 |
| TRACE-AP-REC-001 | `payment`·`settlement`·`refund`의 `REVIEW_REQUIRED → SUCCEEDED\|FAILED` 전이(관리자 전용 상태 없음) + `financial_operation` `REVIEW_REQUIRED → SUCCEEDED\|FAILED`와 근거 `HISTORY_LOOKUP` 자식 | 18, 19, 25, 26 | SEQ-07(결제), SEQ-14(정산), SEQ-15(환불) | §10.3 AC-AP-REC-001 |
| TRACE-AP-REC-002 | `payment.provider_request_started_at`·`institution_tx_id`·`history_count_snapshot`, `ix_payment_recovery` + `financial_operation.request_started_at`(non-null이면 mutation 재전송 금지)과 `HISTORY_LOOKUP` 자식 | 내부: 서버 재시작 복구 | SEQ-03, SEQ-08, SEQ-14(마커 이후 조회 전용 복구) | §10.3 AC-AP-REC-002 |
| TRACE-AP-REC-003 | `agent.status`·`expires_at`, `ix_agent_expiry (status, expires_at)`, §5.2 `ACTIVE → EXPIRED`(`PAYMENT_PENDING` 제외) | 내부: 에이전트 만료 | SEQ-11 | §10.3 AC-AP-REC-003 |
| TRACE-AP-NOTIFY-001 | `notification`(결과 트랜잭션 안 INSERT), `ix_notification_user` | 1, 4, 6, 20, 21, 22, 23, 24 / 내부: 커밋 이후 알림 | SEQ-04, SEQ-13 | §10.4 AC-AP-NOTIFY-001 |
| TRACE-AP-NOTIFY-002 | `notification` 행은 SMS 결과를 저장하지 않음(§3.14), `payment`·`` `order` ``의 상태 불변 | 내부: 커밋 이후 알림(`afterCommit`) | SEQ-13 | §10.4 AC-AP-NOTIFY-002 |
| TRACE-AP-NOTIFY-003 | `notification.body`의 비밀값 금지(§3.14), API 노출 열의 `비노출` 표시(`subscription_id`, `institution_tx_id`, `provider_request_id`, `provider_transaction_id`) | 1, 8, 9, 16, 17, 19 / 내부: 커밋 이후 알림 | SEQ-05, SEQ-07, SEQ-13 | §10.4 AC-AP-NOTIFY-003 |
| TRACE-AP-ORDER-001 | `` `order`.status `` `PAID`·`TICKET_SENT`에서 `settlement` 행이 존재하지 않음(§5.4·§5.5), `ux_settlement_order` | 14, 15, 16, 20, 21, 22(구매자 변심 취소 경로 부재) | SEQ-04, SEQ-14 | §10.5 AC-AP-ORDER-001 |
| TRACE-AP-ORDER-002 | `` `order`.status = CONFIRMED ``와 `settlement (신규) → REQUESTED`의 원자성, `settlement.amount = order.total_amount`, `ux_settlement_order` | 21 confirm / 내부: 자동 구매확정 | SEQ-14 | §10.5 AC-AP-ORDER-002 |
| TRACE-AP-ORDER-003 | `performance_session.starts_at + 24h`(파생), `ix_order_autoconfirm (status, created_at)`, `DISPUTED` 제외 규칙(§5.4) | 16, 20, 23 / 내부: 자동 구매확정 | SEQ-14 | §10.5 AC-AP-ORDER-003 |
| TRACE-AP-ORDER-004 | `settlement`(`linked_account_id`, `amount`, `provider_request_id`, `institution_tx_id`, `provider_request_started_at`), `linked_account.verified_at`, `ix_settlement_recovery`, `ux_settlement_provider_request`, `ux_settlement_institution` + `financial_operation`(`SETTLEMENT`/`ACCOUNT_TRANSFER`, `HISTORY_LOOKUP` 자식) | 5, 6, 21, 25 / 내부: 정산 이체 실행·복구, 보류 이체 해소 | SEQ-14(마커 `PREPARED → STARTED` → 이체 1회 → 조회 전용 복구) | §10.5 AC-AP-ORDER-004 |
| TRACE-AP-ORDER-005 | `` `order` `` `PAID → REFUND_PENDING`(§5.4), `refund (신규) → REQUESTED`(`cause = SELLER_CANCEL`), `ux_refund_payment` | 22 cancel | SEQ-15 | §10.5 AC-AP-ORDER-005 |
| TRACE-AP-ORDER-006 | `dispute`(`resolution`, `resolved_by`), `seller_violation`(`sequence_no`, `ux_seller_violation_dispute`, `ux_seller_violation_sequence`), `user.seller_status`·`sell_suspended_until`, `ix_user_suspension`, `listing SUSPENDED_BY_POLICY`, §5.9 | 23 분쟁 제기, 24 판정 / 내부: 판매 정지 만료 | SEQ-15 | §10.5 AC-AP-ORDER-006 |
| TRACE-AP-ORDER-007 | `refund.cause`로 갈리는 `` `order` `` `REFUND_PENDING → CANCELLED\|REFUNDED`, `payment SUCCEEDED → CANCELLED`, `refund.linked_account_id`, `ux_refund_order`, `ux_refund_payment` + `financial_operation`(`REFUND`/`ACCOUNT_TRANSFER`) | 5, 6, 17, 22, 24, 26 / 내부: 환불 이체 실행·복구, 보류 이체 해소 | SEQ-15(마커 → 이체 1회 → 조회 전용 복구), SEQ-08(보상 환불) | §10.5 AC-AP-ORDER-007 |
| TRACE-AP-ORDER-008 | `settlement`·`refund`의 마커 3종과 유니크 제약, §3.12 마커 갱신 규칙 + `financial_operation`(`ACCOUNT_TRANSFER` 원 작업, `HISTORY_LOOKUP` 자식, `FAILED` 재시도용 새 `PREPARED` 작업, `parent_operation_id`), `ix_settlement_recovery`, `ix_refund_recovery`, `ix_fin_op_status` | 21, 22, 24, 25, 26 / 내부: 정산·환불 복구, 실패 이체 재시도 | SEQ-14(정산 `PREPARED`/`STARTED`/복구), SEQ-15(환불 `PREPARED`/`STARTED`/복구) | §10.5 AC-AP-ORDER-008 |
| TRACE-AP-TEST-001 | 검증 대상 제약: `ux_order_listing`, `ux_payment_agent`, `ux_order_agent`, `ux_payment_institution_tx`와 `listing` 행 잠금·조건부 `agent` 갱신의 동시성 효과 | 내부: 매칭 선점 경로 전체(Testcontainers MySQL) | SEQ-09, SEQ-10 | §10.6 AC-AP-TEST-001 |
| TRACE-AP-TEST-002 | 검증 대상 컬럼: `payment.status`·`unknown_since`·`history_count_snapshot` + `financial_operation.status`의 여섯 시나리오별 최종값 | 내부: 계약 테스트 더블(제공자 대체) | SEQ-04, SEQ-05, SEQ-06, SEQ-07 | §10.6 AC-AP-TEST-002 |
| TRACE-AP-TEST-003 | 검증 대상 컬럼: `payment.provider_request_started_at`, `refund`(`order_id` NULL, `cause = APPROVAL_COMPENSATION`) + `financial_operation.request_started_at`과 `parent_operation_id` 자식 체인 | 내부: 서버 재시작 복구, 승인 후 확정 실패 복구 | SEQ-08, SEQ-14 | §10.6 AC-AP-TEST-003 |
| TRACE-AP-TEST-004 | 검증 대상: `notification` 행의 커밋 경계와 `payment`·`` `order` ``·`listing`·`agent` 상태 불변 | 내부: 커밋 이후 알림(SMS 더블 실패) | SEQ-13 | §10.6 AC-AP-TEST-004 |

### 11.2 소유자 한정 상태 어휘 매트릭스

자동구매가 쓰는 상태 어휘 전체다. 이 목록은 §3의 고정 집합과 동일하며, 소유자를 붙이지 않은 상태 이름은 이 설계에 존재하지 않는다.

```text
payment_method={ACTIVE,REVOKED}
listing={AVAILABLE,RESERVED,PAYMENT_PENDING,SUSPENDED_BY_POLICY,SOLD}
agent={ACTIVE,PAYMENT_PENDING,DONE,PAYMENT_FAILED,PAYMENT_METHOD_INVALID,CANCELLED,EXPIRED}
payment={REQUESTED,UNKNOWN,SUCCEEDED,FAILED,REVIEW_REQUIRED,CANCELLED}
order={PAID,TICKET_SENT,CONFIRMED,REFUND_PENDING,CANCELLED,DISPUTED,REFUNDED}
settlement={REQUESTED,UNKNOWN,SUCCEEDED,FAILED,REVIEW_REQUIRED}
refund={REQUESTED,UNKNOWN,SUCCEEDED,FAILED,REVIEW_REQUIRED}
financial_operation={PREPARED,STARTED,UNKNOWN,SUCCEEDED,FAILED,REVIEW_REQUIRED}
seller_status={ACTIVE,TEMPORARILY_SUSPENDED,PERMANENTLY_SUSPENDED}
```

아래 표는 위 46개 소유자·상태 쌍을 ERD 전이표, API 노출 매핑, 시퀀스에 각각 대조한 결과다. **내부 전용 상태는 API 매핑이 있어야 하지만 사용자 응답 예시에 원값으로 등장할 필요는 없다.**

| 소유자 | 상태 | ERD 전이표 | API 노출(§1.13) | 시퀀스 | 확인 메모 |
|---|---|---|---|---|---|
| `payment_method` | `ACTIVE` | §5.7 `(신규) → ACTIVE`, `ACTIVE → ACTIVE` | `ACTIVE` / `revocation: NONE\|DEFERRED` | SEQ-01, SEQ-12 | 선택 가능 조건은 `ACTIVE AND subscription_id IS NOT NULL AND revocation_requested_at IS NULL`(노출 표현으로는 `revocation = NONE`) |
| `payment_method` | `REVOKED` | §5.7 `ACTIVE → REVOKED`(해지·등록 실패) | `REVOKED` / `revocation: COMPLETED` | SEQ-12 | 나가는 전이 없음. 재등록은 새 행 |
| `listing` | `AVAILABLE` | §5.1 신규·`RESERVED`·`PAYMENT_PENDING`·`SUSPENDED_BY_POLICY`에서 진입 | `AVAILABLE` | SEQ-02, SEQ-03, SEQ-05 | 매칭 후보의 유일한 진입 상태 |
| `listing` | `RESERVED` | §5.1 `AVAILABLE → RESERVED`(가격제안 수락) | `RESERVED` | — | 자동구매는 이 상태를 소비만 한다(공유 경계). 예약 진입·만료를 그리는 다이어그램은 없다 |
| `listing` | `PAYMENT_PENDING` | §5.1 `AVAILABLE\|RESERVED → PAYMENT_PENDING` | `PAYMENT_PENDING`, 허용 행동 없음 | SEQ-02, SEQ-04, SEQ-06, SEQ-07, SEQ-09 | `payment`가 `UNKNOWN`·`REVIEW_REQUIRED`인 동안 머문다(전이의 부재) |
| `listing` | `SUSPENDED_BY_POLICY` | §5.1 `AVAILABLE → SUSPENDED_BY_POLICY`(제재) | `SUSPENDED_BY_POLICY` | SEQ-15 | 판매자 수동 재활성화만 나가는 전이 |
| `listing` | `SOLD` | §5.1 `PAYMENT_PENDING → SOLD` | `SOLD`, 허용 행동 없음 | SEQ-04, SEQ-06, SEQ-07, SEQ-09 | 종결 |
| `agent` | `ACTIVE` | §5.2 `(신규) → ACTIVE`, `ACTIVE → ACTIVE` | `ACTIVE`, 행동 `PATCH`·`EXTEND`·`CANCEL` | SEQ-01, SEQ-02 | 등록 응답의 미체결 값 |
| `agent` | `PAYMENT_PENDING` | §5.2 `ACTIVE → PAYMENT_PENDING`(조건부 1행) | `PAYMENT_PENDING`, 행동 없음(409 `AGENT_NOT_MUTABLE`) | SEQ-04, SEQ-09, SEQ-10, SEQ-11 | 등록 응답이 이 값을 실을 수 있는 경우는 제공자 대사 대기뿐. 나가는 전이는 `DONE`과 `PAYMENT_FAILED` 둘뿐이며, 보상 환불 경로도 `PAYMENT_FAILED`로 종결하므로 갇히는 경우가 없다 |
| `agent` | `DONE` | §5.2 `PAYMENT_PENDING → DONE` | `DONE` + `orderId` | SEQ-04, SEQ-06, SEQ-07 | 종결 |
| `agent` | `PAYMENT_FAILED` | §5.2 `PAYMENT_PENDING → PAYMENT_FAILED`(결제 결과 서비스·관리자 대사, 그리고 보상 환불 복구 서비스) | `PAYMENT_FAILED` + `payment.state = FAILED\|OFFSET_BY_REFUND`, 행동 `RECREATE` | SEQ-05, SEQ-07, SEQ-08 | `payment` 소유의 `FAILED`와 다른 토큰이다. 보상 환불로 종결한 건은 `payment CANCELLED`와 짝을 이룬다 |
| `agent` | `PAYMENT_METHOD_INVALID` | §5.2 `ACTIVE → PAYMENT_METHOD_INVALID`(해지 요청 수락 시점) | `PAYMENT_METHOD_INVALID`, 행동 `RECREATE`(다른 카드) | SEQ-12 | 제공자 해지 확정 이전에 전이한다 |
| `agent` | `CANCELLED` | §5.2 `ACTIVE → CANCELLED`(구매자) | `CANCELLED`, 행동 `RECREATE` | — | 사용자 취소를 그리는 다이어그램은 없다(SEQ-11은 `EXPIRED`만 그린다). `payment`·`` `order` `` 소유의 `CANCELLED`와 다른 토큰이다 |
| `agent` | `EXPIRED` | §5.2 `ACTIVE → EXPIRED`(만료 스케줄러) | `EXPIRED`, 행동 `RECREATE` | SEQ-11 | `PAYMENT_PENDING`은 만료시키지 않는다 |
| `payment` | `REQUESTED` | §5.3 `(신규) → REQUESTED` | 내부 상태. 노출은 `AWAITING_RESULT` | SEQ-01, SEQ-02, SEQ-04 | `settlement`·`refund` 소유의 `REQUESTED`와 다른 토큰이다 |
| `payment` | `UNKNOWN` | §5.3 `REQUESTED → UNKNOWN` | 내부 상태. 노출은 `AWAITING_RESULT` | SEQ-06 | 자동구매만 폴링. 수동·제안은 같은 트랜잭션에서 `REVIEW_REQUIRED` |
| `payment` | `SUCCEEDED` | §5.3 `REQUESTED\|UNKNOWN\|REVIEW_REQUIRED → SUCCEEDED` | `PAID` | SEQ-04, SEQ-06, SEQ-07 | 노출 이름이 내부 이름과 다르다 |
| `payment` | `FAILED` | §5.3 `REQUESTED\|UNKNOWN\|REVIEW_REQUIRED → FAILED` | `FAILED` | SEQ-05, SEQ-07 | **owner-qualified**. `agent.PAYMENT_FAILED`와 혼동 금지 |
| `payment` | `REVIEW_REQUIRED` | §5.3 `UNKNOWN → REVIEW_REQUIRED` | `UNDER_REVIEW` | SEQ-07 | `listing`·`agent`는 `PAYMENT_PENDING` 유지 |
| `payment` | `CANCELLED` | §5.3 `SUCCEEDED → CANCELLED`(환불 상쇄) | `OFFSET_BY_REFUND` | SEQ-08, SEQ-15 | 카드 거래 취소가 아니다 |
| `order` | `PAID` | §5.4 `(신규) → PAID` | `PAID` | SEQ-04, SEQ-06, SEQ-07, SEQ-09 | 에스크로 시작 |
| `order` | `TICKET_SENT` | §5.4 `PAID → TICKET_SENT` | `TICKET_SENT` | SEQ-14(자동확정 대상에 포함) | 이행 표시일 뿐 구매확정이 아니다 |
| `order` | `CONFIRMED` | §5.4 `PAID\|TICKET_SENT\|DISPUTED → CONFIRMED` | `CONFIRMED` + `settlement.state` | SEQ-14 | `settlement REQUESTED`와 원자적 |
| `order` | `REFUND_PENDING` | §5.4 `PAID → REFUND_PENDING`, `DISPUTED → REFUND_PENDING` | `REFUND_PENDING` + `refund.state` | SEQ-15 | `refund REQUESTED`와 원자적 |
| `order` | `CANCELLED` | §5.4 `REFUND_PENDING → CANCELLED`(`cause = SELLER_CANCEL`) | `CANCELLED` + `refund.state` | SEQ-15 | **owner-qualified**. `agent.CANCELLED`·`payment.CANCELLED`와 다른 토큰 |
| `order` | `DISPUTED` | §5.4 `PAID\|TICKET_SENT → DISPUTED` | `DISPUTED` + `dispute` 요약 | SEQ-15 | 자동확정과 정산을 중단 |
| `order` | `REFUNDED` | §5.4 `REFUND_PENDING → REFUNDED`(`cause = DISPUTE_BUYER_WON`) | `REFUNDED` + `refund.state` | SEQ-15 | 종결 |
| `settlement` | `REQUESTED` | §5.5 `(신규) → REQUESTED`, `FAILED → REQUESTED`(새 작업) | `REQUESTED`(+ `awaitingSellerAccount`) | SEQ-14 | 인증 계좌가 없으면 이 상태로 보류 |
| `settlement` | `UNKNOWN` | §5.5 `REQUESTED → UNKNOWN` | 내부 상태. 노출은 `AWAITING_RESULT` | SEQ-14 | 두 번째 이체 0회 |
| `settlement` | `SUCCEEDED` | §5.5 `REQUESTED\|UNKNOWN\|REVIEW_REQUIRED → SUCCEEDED` | `SUCCEEDED` + `completedAt` | SEQ-14 | 종결 |
| `settlement` | `FAILED` | §5.5 `REQUESTED\|UNKNOWN\|REVIEW_REQUIRED → FAILED` | `FAILED` | SEQ-14 | **owner-qualified**. 재시도는 새 `PREPARED` 작업 |
| `settlement` | `REVIEW_REQUIRED` | §5.5 `UNKNOWN → REVIEW_REQUIRED`, `FAILED → REVIEW_REQUIRED`(자동 재시도 5회 한도 도달) | `UNDER_REVIEW` + `operationRef`(ADMIN) | SEQ-14 | 엔드포인트 25가 해소 |
| `refund` | `REQUESTED` | §5.6 `(신규) → REQUESTED`, `REQUESTED → REQUESTED`(보류 유지), `FAILED → REQUESTED`(재시도) | `REQUESTED`(+ `awaitingBuyerAccount`) | SEQ-08, SEQ-15 | 계좌 미연결이면 이체 단계에 진입하지 않는다 |
| `refund` | `UNKNOWN` | §5.6 `REQUESTED → UNKNOWN` | 내부 상태. 노출은 `AWAITING_RESULT` | SEQ-08, SEQ-15 | 두 번째 이체 0회 |
| `refund` | `SUCCEEDED` | §5.6 `REQUESTED\|UNKNOWN\|REVIEW_REQUIRED → SUCCEEDED` | `SUCCEEDED` + `completedAt` | SEQ-08, SEQ-15 | `payment CANCELLED`와 같은 트랜잭션 |
| `refund` | `FAILED` | §5.6 `REQUESTED\|UNKNOWN\|REVIEW_REQUIRED → FAILED` | `FAILED` | SEQ-15 | **owner-qualified**. 주문은 `REFUND_PENDING`에 머문다 |
| `refund` | `REVIEW_REQUIRED` | §5.6 `UNKNOWN → REVIEW_REQUIRED`, `FAILED → REVIEW_REQUIRED`(자동 재시도 5회 한도 도달) | `UNDER_REVIEW` + `operationRef`(ADMIN) | SEQ-15 | 엔드포인트 26이 해소 |
| `financial_operation` | `PREPARED` | §5.8 `(신규) → PREPARED` | 비노출 | SEQ-01, SEQ-04, SEQ-08, SEQ-12, SEQ-14, SEQ-15 | 원 mutation을 발행할 수 있는 유일한 상태 |
| `financial_operation` | `STARTED` | §5.8 `PREPARED → STARTED` | 비노출 | SEQ-04, SEQ-12, SEQ-14, SEQ-15 | 이후에는 자식 작업 생성만 가능 |
| `financial_operation` | `UNKNOWN` | §5.8 `STARTED → UNKNOWN` | 비노출 | SEQ-01, SEQ-06, SEQ-12, SEQ-14 | 조회 전용 복구만 |
| `financial_operation` | `SUCCEEDED` | §5.8 `STARTED\|UNKNOWN\|REVIEW_REQUIRED → SUCCEEDED` | `SUCCEEDED`(ADMIN) | SEQ-04, SEQ-12 | — |
| `financial_operation` | `FAILED` | §5.8 `STARTED\|UNKNOWN\|REVIEW_REQUIRED → FAILED` | `FAILED`(ADMIN) | SEQ-05, SEQ-14 | **owner-qualified**. 원 실패 작업은 재전송 0회 |
| `financial_operation` | `REVIEW_REQUIRED` | §5.8 `UNKNOWN → REVIEW_REQUIRED` | `UNDER_REVIEW`(ADMIN) + `operationRef` | SEQ-07 | 관리자만 해소 |
| `seller_status` | `ACTIVE` | §5.9 `TEMPORARILY_SUSPENDED → ACTIVE`(정지 만료) | `ACTIVE` | SEQ-15 | 매물은 자동 재활성화하지 않는다 |
| `seller_status` | `TEMPORARILY_SUSPENDED` | §5.9 `ACTIVE\|TEMPORARILY_SUSPENDED → TEMPORARILY_SUSPENDED` | `TEMPORARILY_SUSPENDED` + `sellSuspendedUntil`(본인) | SEQ-15 | `sell_suspended_until`은 이 상태에서만 non-null |
| `seller_status` | `PERMANENTLY_SUSPENDED` | §5.9 `ACTIVE\|TEMPORARILY_SUSPENDED → PERMANENTLY_SUSPENDED` | `PERMANENTLY_SUSPENDED` | SEQ-15 | 나가는 전이 없음 |

**동음이의 토큰 확인.** 소유자 없이 쓰면 충돌하는 이름은 다음 넷이며, 위 표에서 모두 소유자 한정 토큰으로 확인했다.

- `FAILED`: `payment`·`settlement`·`refund`·`financial_operation` 네 소유자가 각자 갖는다. `agent.PAYMENT_FAILED`는 **다른 토큰**이며 `agent`에는 `FAILED`가 없다.
- `CANCELLED`: `agent`(구매자 취소), `payment`(환불 상쇄), `` `order` ``(판매자 취소 종결) 세 소유자가 각자 갖는다. 셋은 서로 다른 사건이다.
- `ACTIVE`: `payment_method`, `agent`, `user.seller_status` 세 소유자가 각자 갖는다.
- `UNKNOWN`·`REVIEW_REQUIRED`·`SUCCEEDED`·`REQUESTED`: `payment`·`settlement`·`refund`·`financial_operation`이 같은 이름을 쓰지만 각자의 행에서 독립적으로 전이한다. 카드 승인 불명확이 `REVIEW_REQUIRED`로 만드는 것은 `payment` 하나뿐이다(§3.1).

**노출 이름이 내부 이름과 다른 경우**는 넷이다. `payment.REQUESTED`·`UNKNOWN`과 `settlement`·`refund`의 `UNKNOWN`은 `AWAITING_RESULT`, 모든 소유자의 `REVIEW_REQUIRED`는 `UNDER_REVIEW`, `payment.SUCCEEDED`는 `PAID`, `payment.CANCELLED`는 `OFFSET_BY_REFUND`로 보인다. 내부 대사 단계를 사용자 화면 상태로 만들지 않기 위한 규칙이며 새 상태를 만드는 것이 아니다.
