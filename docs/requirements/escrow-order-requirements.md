# 에스크로 주문 기능 요구사항 정의서

> 파생 원본: `docs/superpowers/specs/2026-08-25-getit-design.md` §3 거래·정산 모델, §11 에스크로 상태머신·분쟁, §13.5 제안가 결제, §14 수수료·정산 정책
> 참조(정본 아님): `docs/requirements/automatic-purchase-requirements.md`(AP-*), `docs/api/automatic-purchase-api.md` §4.3, `docs/integrations/ssafy-card-payment-contract.md`
> 작성일: 2026-08-27 · 접두사: `ESCROW`

## 1. 목적과 범위

주문(`order`)의 생명주기 전체와, 수동구매·가격제안가 결제라는 두 개의 사람 주도 주문 생성 경로를 정의한다. 구체적으로는 매물 상세에서의 즉시 구매와 수락된 가격제안의 결제가 어떻게 주문이 되는지, 생성된 주문이 `PAID`에서 종결 상태까지 어떤 전이를 지나는지, 자동확정과 분쟁이 그 전이를 어떻게 바꾸는지, 그리고 에스크로 금액이 어떻게 계산되고 어떤 사건이 정산·환불을 촉발하는지를 다룬다.

GETIT의 거래 모델은 에스크로다. `카드 승인 → 판매자 발송·전달 → 구매자 인수 → 구매확정 → 판매자 계좌 정산` 순서이며, 카드 승인금은 구매확정 또는 자동확정 전까지 논리적 에스크로로 보유한다.

**티켓 인수는 사람이 한다(PIN·직거래·택배).** 플랫폼의 자동화 경계는 "조건 충족 → 카드 승인 → 주문 생성 → 알림"까지이고, 실물·PIN의 전달과 수령 확인, 그리고 구매확정은 사람이 한다. GETIT은 티켓이 실제로 인수되었는지를 기계적으로 판정할 수단이 없으므로 주문 상태는 사람의 표시(`TICKET_SENT`, 구매확정)와 시간(자동확정)으로만 움직인다. `TICKET_SENT`를 자동확정의 기준이나 정산의 조건으로 삼지 않는 이유도 이것이다 — 판매자의 일방적 표시이므로 인수의 증거가 되지 못한다.

### 1.1 범위 밖 (원본 문서가 만들지 않기로 한 것 + 다른 문서가 정본인 것)

- **부분환불**과 **분쟁 상담** 기능은 만들지 않는다(설계 §11.3 명시). 관리자는 전액 환불 또는 전액 정산 둘 중 하나만 선택한다.
- **자동확정 후의 에스크로 분쟁·환불**은 허용하지 않는다(설계 §11.3 명시). 별도 신고 창구를 두더라도 종결된 주문 상태와 정산은 되돌리지 않는다.
- **플랫폼 수수료 계산·컬럼·화면**, **부분 구매**, **GETIT 자체 잔액·충전·출금**은 만들지 않는다.
- 원 카드 거래를 되돌리는 방식의 환불은 쓰지 않는다. 근거는 `docs/integrations/ssafy-card-payment-contract.md`의 3중 제약(카드 원문·CVC 필수, 정기결제 즉시 결제의 취소 식별자 부재, 청구서 발행 후 불가)이며, 환불은 플랫폼 정산 계좌에서 상대방의 1원 인증 완료 계좌로 보내는 전액 이체다.
- **정산·환불의 외부 이체 실행, durable 시작 마커, `UNKNOWN` 복구, `REVIEW_REQUIRED` 에스컬레이션**은 AP-ORDER-004·007·008이 정본이다. 이 문서는 그 외부 호출을 촉발하는 사건과 주문 측 결과만 정의한다.
- **카드 승인 자체(요청·응답 분류·재시도 금지·대사)**는 AP-PAY-001~010, AP-REC-001~003이 정본이다. 특히 승인 응답의 세 갈래 분류표는 `docs/api/automatic-purchase-api.md` §4.3이 정본이다.
- **구매확정·자동확정·판매자 취소가 만드는 트랜잭션의 모양**(무엇을 한 트랜잭션에 기록하고 무엇을 커밋 밖으로 내보내는지, 자동확정 시한과 분쟁 시 중단)은 AP-ORDER-002·003·005가 정본이다. 이 문서는 그 전이를 누가 어떤 상태에서 촉발할 수 있는지와 주문 측 결과만 정의한다.
- **매물 행 잠금 경쟁의 승패 규칙**은 AP-MATCH-008이 정본이다.
- **웹 알림 선저장 + 커밋 후 SMS**는 AP-NOTIFY-001~003이 정본이다. 이 문서는 알림을 발생시키는 주문 사건만 지목한다.
- **허위 연석 판정 결과의 제재 적용(위반 횟수·정지 기간·매물 `SUSPENDED_BY_POLICY` 전환)**은 AP-ORDER-006이 정본이고, **제재 상태에서의 행동 제약과 사용자 화면 표시**는 `docs/requirements/account-requirements.md`(ACC)가 정본이다. 이 문서는 분쟁의 접수·증빙·판정 절차 자체만 정의한다.
- **가격제안의 생성·수락·10분 예약·만료**는 `docs/requirements/offer-chat-requirements.md`(OFFER)가 정본이다. 이 문서는 수락된 제안이 결제되어 주문이 되는 지점만 정의한다.
- **매물 상태 전이의 매물 측 규칙**은 `docs/requirements/listing-requirements.md`(LIST)가 정본이다.

### 1.2 오류코드 관례 (여섯 요구사항 문서 공통, 이 절이 유일한 규범 진술)

공유 계약의 HTTP 코드 규율(404 = 없는 리소스·없는 기능, 409 = 상태·버전·멱등 충돌, 422 = 값 검증 실패)을 요청 필드 단위까지 내린 관례를 여기서 한 번만 정한다. `ACC`·`LIST`·`SRCH`·`OFFER`·`PERF` 문서는 이 절을 참조하며 다시 정의하지 않는다.

- **(a) 엔드포인트 스키마에 없는 필드가 요청에 실렸다 → 400 형식 오류.** 서버가 해석할 자리가 없는 값이므로 값 검증 이전 단계에서 끊는다. 조용히 무시하지 않는 이유는 무시하면 요청자가 그 값이 반영됐다고 믿기 때문이다.
- **(b) 스키마에 있는 필드에 허용되지 않는 값이 실렸다 → 422 값 검증 실패.**
- **(c) 자기 소유가 아닌 리소스에 대한 행위 → 403 권한 없음.** 존재를 숨기는 404로 바꾸지 않는다. GETIT의 주문과 매물은 이미 거래 양측 모두에게 보이므로 숨겨서 얻는 것이 없고, 숨기면 정상 사용자가 자기 요청이 왜 실패했는지 알 수 없다.
- **(d) 엔드포인트 자체가 존재하지 않는 기능에 대한 호출 → 404.**

상태·버전·멱등 충돌은 종전대로 409다.

## 2. 액터

- 구매자
- 판매자
- 관리자
- API
- 자동확정 스케줄러
- 정산·환불 복구 서비스 (AP-ORDER-008이 정본)
- SSAFY 교육용 금융망
- 웹 알림 저장소

## 3. 요구사항 매니페스트

| ID | Normative rule |
|---|---|
| ESCROW-BUY-001 | Manual purchase pays an AVAILABLE listing with ordinary card payment and forbids the seller buying their own listing. |
| ESCROW-BUY-002 | Offer-price payment is available only to the accepting offer's buyer inside the reservation window and charges the accepted unit price. |
| ESCROW-BUY-003 | Both human purchase paths take the listing row lock first and terminate with a state conflict when they lose it. |
| ESCROW-BUY-004 | An approved manual or offer purchase joins the common payment and order flow with a null agent reference. |
| ESCROW-BUY-005 | An ambiguous manual or offer approval creates no order and keeps the listing held until administrator reconciliation. |
| ESCROW-STATE-001 | Only the seller marks PAID as TICKET_SENT, and the mark is fulfilment evidence rather than purchase confirmation. |
| ESCROW-STATE-002 | Only that order's buyer may confirm, and only from PAID or TICKET_SENT, with the resulting transaction shape canonical in AP-ORDER-002. |
| ESCROW-STATE-003 | The automatic confirmation scheduler applies AP-ORDER-003 to due orders, and its order-side effect is identical to a buyer confirmation. |
| ESCROW-STATE-004 | A buyer cannot cancel a paid order for a change of mind on any purchase path. |
| ESCROW-STATE-005 | Only the seller may cancel and only from PAID, TICKET_SENT onward being a state conflict, with the resulting transaction shape canonical in AP-ORDER-005. |
| ESCROW-STATE-006 | A buyer dispute moves PAID or TICKET_SENT to DISPUTED and halts automatic confirmation and settlement. |
| ESCROW-STATE-007 | Administrator resolution sends a buyer win to REFUND_PENDING and a seller win to CONFIRMED. |
| ESCROW-STATE-008 | The seven documented arrows are the only order transitions and terminal states have no outgoing transition. |
| ESCROW-DISPUTE-001 | Only the order's buyer may open one OPEN dispute, from PAID or TICKET_SENT, before automatic confirmation. |
| ESCROW-DISPUTE-002 | A dispute requires exactly one fixed reason code and a non-empty description. |
| ESCROW-DISPUTE-003 | Evidence is at most 3 images of at most 5MB each, stored on the application server local disk with path, original name, MIME type, and size in the database. |
| ESCROW-DISPUTE-004 | The administrator decides BUYER_WON or SELLER_WON from the order and listing snapshot, the trade chat, and the submitted evidence, and the dispute becomes RESOLVED. |
| ESCROW-DISPUTE-005 | Partial refund, dispute consultation, and post-automatic-confirmation disputes do not exist. |
| ESCROW-AMT-001 | Escrow amount is unit price times quantity plus shipping fee, snapshotted on the order at approval time. |
| ESCROW-AMT-002 | This rule is the single normative statement of the shipping fee constant: exactly 3,000 KRW for SHIPPING and 0 otherwise. |
| ESCROW-AMT-003 | The platform fee is 0% and no fee calculation, column, or screen exists. |
| ESCROW-AMT-004 | Seller settlement equals goods amount plus the full shipping fee, identical to what the buyer paid. |
| ESCROW-FLOW-001 | The order lifecycle is identical for automatic, manual, and offer-price purchases and branches only on the agent reference. |
| ESCROW-FLOW-002 | REFUND_PENDING persists until the external transfer succeeds, and the order is never marked terminal before it. |
| ESCROW-FLOW-003 | Ticket handover and purchase confirmation are human actions that the platform never infers automatically. |

## 4. 수동구매·제안가 결제 주문 생성

수동구매와 가격제안가 결제는 사용자가 결제 화면에 카드 정보를 입력하는 **일반 카드 결제**(`createCreditCardTransaction`)를 쓴다. 자동구매만 정기결제 즉시 결제를 쓴다는 경로 구분은 AP-PAY-010이 정본이며, 세 경로는 승인 후 공통 `payment`·`order` 흐름으로 합류한다.

- **ESCROW-BUY-001** 구매자는 `AVAILABLE` 매물의 상세 화면에서 즉시 구매를 요청하고, 서버는 일반 카드 결제 승인 한 번으로 주문을 만든다.
  - 판매자가 자기 매물을 구매하는 요청은 상태 충돌로 거부한다.
  - 매물이 `AVAILABLE`이 아니면(`RESERVED`·`PAYMENT_PENDING`·`SUSPENDED_BY_POLICY`·`SOLD`) 상태 충돌로 거부하고 어떤 상태도 바꾸지 않는다.
  - 매수는 매물 전량과 정확히 일치해야 한다. 부분 구매는 기능 자체가 없다(AP-MATCH-007이 정본).
  - 더치 매물의 단가는 시간의 함수이므로 구매 요청은 구매자가 화면에서 본 단가를 함께 보내 체결 직전 계산값과 다르면 거부한다. 값 검증 실패로 처리하며 승인을 호출하지 않는다.
- **ESCROW-BUY-002** 수락된 가격제안의 결제는 그 제안을 낸 구매자만, 예약이 유효한 동안, 수락된 제안 단가로 수행한다.
  - 제안의 상태 전이(`PENDING`·`ACCEPTED`·`PAID`·`REJECTED`·`WITHDRAWN`·`EXPIRED`)와 10분 예약·만료는 OFFER 문서가 정본이다. 여기서는 결제가 성립하는 조건과 그 결과 만들어지는 주문만 정의한다.
  - 예약 대상이 아닌 구매자의 결제 요청, 예약이 끝난 뒤의 결제 요청은 상태 충돌로 거부한다.
  - 주문 단가는 매물 공개가격이 아니라 수락된 제안 단가다. 예약 중에도 공개가격은 그대로 유지되므로 두 값이 다를 수 있다.
- **ESCROW-BUY-003** 수동구매와 제안가 결제는 결제 승인 전에 매물 행 잠금을 잡고, 잠금 경쟁에서 지면 바뀐 상태를 확인한 뒤 상태 충돌로 종료한다.
  - 매물 등록·수정에서 시작한 자동 매칭이 같은 매물의 동시 수동 구매를 이기는 이유와 잠금 순서 규칙은 AP-MATCH-008이 정본이다. 이 문서는 진 쪽의 주문 측 결과만 규정한다 — 승인을 호출하지 않고, `payment`와 `order`를 만들지 않는다.
  - 진 쪽에는 알림을 보내지 않는다.
- **ESCROW-BUY-004** 승인에 성공한 수동·제안 주문은 `payment SUCCEEDED`·`order PAID`·`listing SOLD`를 한 트랜잭션으로 기록하며 `order.agent_id`는 NULL이다.
  - 결과 트랜잭션의 원자성과 성공 시 기록 항목은 AP-PAY-003이 정본이다. 이 문서가 더하는 것은 사람 주도 경로에는 종결시킬 에이전트가 없다는 사실 하나다.
  - 명확한 거절은 `payment FAILED`와 `listing AVAILABLE`로 끝나며 주문을 만들지 않는다. 다른 카드로 연속 승인 시도를 하지 않는다.
  - GETIT은 결제 화면에서 받은 카드번호 전체와 CVC를 저장하지 않는다.
- **ESCROW-BUY-005** 수동·제안 결제의 불명확한 승인 응답은 주문을 만들지 않고 매물을 `PAYMENT_PENDING`으로 붙잡아 둔 채 관리자 대사를 기다린다.
  - 응답 분류표와 경로별 대사 계약은 `docs/api/automatic-purchase-api.md` §4.3이 정본이다. 이 경로에 스케줄러 폴링이 0회이고 `UNKNOWN` 기록과 `REVIEW_REQUIRED` 전이가 같은 트랜잭션에서 끝나는 것은 조회 API가 카드번호 원문과 CVC를 요구하는데 GETIT이 둘 다 저장하지 않아 **서버 측 조회 수단이 원천적으로 없기 때문**이다.
  - 주문 측 결과는 하나다. 주문이 없으므로 판매자에게 아무 이행 의무가 생기지 않고, 매물이 재판매되지 않으며, 구매자는 확인 대기 안내를 받는다. 재승인은 하지 않는다.

## 5. 주문 상태머신

`order.status`의 전이는 설계 §11.2의 일곱 개 화살표가 전부다.

```
PAID ──판매자 티켓 전송──> TICKET_SENT
PAID 또는 TICKET_SENT ──구매자 구매확정──> CONFIRMED
PAID 또는 TICKET_SENT ──공연 시작 24시간 경과──> CONFIRMED
PAID ──판매자 취소──> REFUND_PENDING ──환불 이체 성공──> CANCELLED
PAID 또는 TICKET_SENT ──구매자 분쟁──> DISPUTED
DISPUTED ──관리자 구매자 승소──> REFUND_PENDING ──환불 이체 성공──> REFUNDED
DISPUTED ──관리자 판매자 승소──> CONFIRMED
```

- **ESCROW-STATE-001** 판매자만 `PAID` 주문을 `TICKET_SENT`로 표시할 수 있고, 이 표시는 이행 사실의 기록일 뿐 구매확정이 아니다.
  - 판매자가 표시를 빠뜨려도 구매자는 구매확정할 수 있고 기한이 지나면 자동확정된다. 따라서 `TICKET_SENT`는 어떤 다른 전이의 전제 조건도 아니다.
  - `TICKET_SENT`는 정산을 만들지 않으며 판매자 계좌에 아무것도 입금되지 않는다.
- **ESCROW-STATE-002** 구매확정은 그 주문의 구매자 본인만, `PAID` 또는 `TICKET_SENT`에서만 호출할 수 있다.
  - 판매자·제3자의 호출은 권한 없음, 그 밖의 상태에서의 호출은 상태 충돌로 거부한다.
  - 확정이 만드는 트랜잭션의 모양(`CONFIRMED` + `settlement(REQUESTED)`를 한 트랜잭션에 기록하고 외부 이체는 커밋 밖에서 실행)은 AP-ORDER-002가 정본이며 여기서 다시 쓰지 않는다. 이 문서가 더하는 것은 호출 주체와 허용 상태, 그리고 이 시점부터 주문이 종결되어 되돌릴 수 없다는 점이다.
  - 정산액 계산은 §7이 정본이다.
- **ESCROW-STATE-003** 자동확정 스케줄러는 확정 시한이 지난 `PAID`·`TICKET_SENT` 주문에 AP-ORDER-003을 적용하며, 주문 측 결과는 구매자 구매확정과 완전히 동일하다.
  - 자동확정의 규범 진술 — 공연 시작 24시간 후, 분쟁 발생 시 중단 — 은 AP-ORDER-003이 정본이다. 기준 시각이 거래방식이나 판매자의 `TICKET_SENT` 표시 시각과 무관하다는 것도 그 규칙에서 나온다.
  - 이 문서가 더하는 것은 둘이다. 그 판정을 수행하는 주체가 앱 서버 내 자동확정 스케줄러라는 것(§10의 가정 2가 주기를 확정한다)과, 그 결과 주문이 `CONFIRMED`가 되어 `ESCROW-STATE-008`의 종결 상태 규칙을 그대로 따른다는 것이다.
  - `DISPUTED` 주문은 스캔 대상에서 제외한다. 자동확정 중단 자체는 AP-ORDER-003이, 분쟁이 주문을 `DISPUTED`로 옮기는 것은 `ESCROW-STATE-006`이 규정한다.
  - **최소 분쟁 기간은 자동확정 규칙이 아니라 구매 시점의 회차 검증이 보장한다.** AP-ORDER-003은 "공연 시작 +24시간"이라는 시한만 정할 뿐 그 시한이 주문 생성 시점보다 미래인지는 따지지 않으므로, 이미 시작한 공연의 매물로 주문이 만들어지면 생성 즉시 시한이 지난 주문 — 구매자가 분쟁을 제기할 시간이 0인 주문 — 이 나온다. 그 경우가 아예 생기지 않는 근거는 이 문서 밖에 있다. 지난 회차로는 매물을 새로 등록할 수 없고(`PERF-SESSION-007`), 등록 이후 회차가 지나간 `AVAILABLE` 매물은 스케줄러가 비활성 처리해(`LIST-STATE-008`) 수동 구매(`ESCROW-BUY-001`)와 매칭 후보에서 빠지기 때문이다. 따라서 자동확정 스케줄러는 시한 판정만 하면 되고, 여기서 별도의 최소 유예 규칙을 더하거나 AP-ORDER-003을 다시 쓰지 않는다.
- **ESCROW-STATE-004** 구매자는 결제 후 단순 변심으로 주문을 취소할 수 없으며, 이 규칙은 자동구매·수동구매·제안가 결제에 동일하게 적용한다.
  - 구매자 취소 기능 자체를 만들지 않는다. 요청은 없는 기능으로 응답한다.
  - 구매자가 결제 후 되돌릴 수 있는 경로는 분쟁 제기 하나뿐이며, 그것도 고정 사유와 증빙을 요구하는 관리자 중재형이다.
- **ESCROW-STATE-005** 주문 취소는 판매자만, 티켓 전송 전인 `PAID`에서만 할 수 있다.
  - `TICKET_SENT` 이후의 판매자 취소 요청은 상태 충돌(409)로 거부한다. 구매자의 취소는 경로 자체가 없다(`ESCROW-STATE-004`).
  - 취소가 만드는 트랜잭션의 모양(`REFUND_PENDING` + `refund(REQUESTED)`를 한 트랜잭션에 기록하고 외부 이체는 커밋 밖에서 실행)과 전액 환불이라는 것은 AP-ORDER-005가 정본이며 여기서 다시 쓰지 않는다.
  - 판매자 신뢰도 불이익이 실제로 무엇인지는 `ACC-PROF-005`가 정본이다 — `CANCELLED` 주문 집계로 계산하며 별도 컬럼도 별도 이력 기록도 두지 않는다. 이 불이익은 §6의 허위 연석 제재와 별개의 사안이다.
- **ESCROW-STATE-006** 구매자 분쟁 접수는 `PAID` 또는 `TICKET_SENT` 주문을 `DISPUTED`로 바꾸고, 그 주문의 자동확정과 정산을 중단한다.
  - `DISPUTED` 동안에는 구매확정, 판매자 취소, 자동확정을 모두 거부한다. 주문을 움직일 수 있는 것은 관리자 판정뿐이다.
  - 분쟁 중에는 `settlement`를 만들지 않는다.
- **ESCROW-STATE-007** 관리자 판정이 `BUYER_WON`이면 주문을 `REFUND_PENDING`으로 바꾸고 `refund(REQUESTED)`를 만드는 한 트랜잭션 뒤 외부 금융망을 호출하며, `SELLER_WON`이면 주문을 `CONFIRMED`로 바꾸고 `settlement(REQUESTED)`를 만든다.
  - 두 판정 모두 전액 처리다. 상품금액과 배송비를 나누어 일부만 돌려주는 결과는 존재하지 않는다.
  - `BUYER_WON`으로 확정된 허위 연석 분쟁의 판매자 제재 적용은 AP-ORDER-006이 정본이다.
- **ESCROW-STATE-008** 위 일곱 개 화살표에 없는 전이는 모두 거부하며, `CONFIRMED`·`CANCELLED`·`REFUNDED`는 나가는 전이가 없는 종결 상태다.
  - `REFUND_PENDING`은 종결 상태가 아니라 구매자 계좌로의 환불 이체 결과를 기다리는 상태다.
  - 거부는 상태 충돌로 응답하며 어떤 상태도 바꾸지 않는다. 주문 변경 요청은 정수 `version`을 요구하고 불일치는 버전 충돌로 거부한다.

## 6. 분쟁

분쟁은 **관리자 중재형**이다. 6주 데모에서 자동 판정이나 상담 인력을 전제할 수 없고, 티켓 인수 자체가 플랫폼 밖에서 사람 사이에 일어나므로 판단 근거를 기계가 만들 방법이 없기 때문이다.

**경계**: 이 절은 분쟁의 접수·증빙·판정 절차만 정의한다. `FALSE_ADJACENCY` 구매자 승소가 낳는 판매 제재의 적용 규칙은 AP-ORDER-006이, 제재 상태에서 판매자가 할 수 있는 행동과 그 표시는 ACC 문서가 정본이다.

- **ESCROW-DISPUTE-001** 주문의 구매자 본인만, 자동확정 전에, `PAID` 또는 `TICKET_SENT` 주문에 대해 분쟁을 접수할 수 있고 한 주문에 `OPEN` 분쟁은 하나만 존재한다.
  - 이미 `OPEN` 분쟁이 있는 주문의 추가 접수, 종결 상태 주문의 접수, 자동확정 시각이 지난 주문의 접수는 모두 상태 충돌로 거부한다.
  - 판매자와 제3자의 접수 요청은 §1.2 (c)에 따라 403 권한 없음으로 거부한다. 주문의 존재를 숨기는 404로 바꾸지 않는다 — 주문은 이미 구매자와 판매자 양쪽에 보이므로 숨겨서 얻는 것이 없다.
- **ESCROW-DISPUTE-002** 분쟁 접수는 `TICKET_NOT_DELIVERED`·`TICKET_INFO_MISMATCH`·`FALSE_ADJACENCY`·`UNUSABLE_OR_DUPLICATE_TICKET`·`FALSE_FACE_VALUE`·`OTHER` 중 정확히 하나의 사유와 비어 있지 않은 설명을 요구한다.
  - 사유는 고정 목록이며 자유 입력 사유를 만들지 않는다. 목록 밖의 값과 빈 설명은 값 검증 실패로 거부한다.
  - 사유를 하나로 제한하는 이유는 관리자 판정이 승소·패소 두 갈래뿐이어서 사유를 여러 개 받아도 처리 결과가 갈리지 않기 때문이다.
- **ESCROW-DISPUTE-003** 증빙 이미지는 분쟁당 최대 3장, 장당 최대 5MB이며 앱 서버 로컬 디스크에 저장하고 DB에는 파일 경로·원본명·MIME 타입·크기를 기록한다.
  - 장수 초과와 용량 초과는 값 검증 실패로 거부하고 어떤 파일도 저장하지 않는다.
  - 별도 오브젝트 스토리지를 두지 않는다. 앱 서버 1대 구성이므로 로컬 디스크로 충분하다.
- **ESCROW-DISPUTE-004** 관리자는 주문·매물 스냅샷, 거래 채팅, 제출된 증빙을 근거로 `BUYER_WON` 또는 `SELLER_WON` 하나만 선택하고, 판정과 동시에 분쟁은 `RESOLVED`가 된다.
  - 관리자 역할만 호출할 수 있다. 일반 사용자 호출은 권한 없음으로 거부한다.
  - 판정 결과에 따른 주문 전이는 ESCROW-STATE-007이 규정한다. 판정은 분쟁과 주문을 같은 트랜잭션에서 함께 바꾼다.
  - 이미 `RESOLVED`인 분쟁의 재판정 요청은 상태 충돌로 거부한다. 판정을 뒤집는 기능을 만들지 않는다.
- **ESCROW-DISPUTE-005** 부분환불, 분쟁 상담, 자동확정 이후의 에스크로 분쟁·환불은 기능으로 만들지 않는다.
  - 부분환불 금액을 담는 필드와 화면을 만들지 않는다. 판정은 전액 환불 또는 전액 정산 둘 중 하나로만 귀결된다.
  - 자동확정 이후의 분쟁 접수 요청은 없는 기능이 아니라 시한이 지난 상태 충돌로 거부한다. 종결된 주문 상태와 이미 실행된 정산은 되돌리지 않는다.

## 7. 금액 계산

```
에스크로 금액 = 티켓 단가 × 매수 + 배송비
구매자 결제액 = 티켓 상품금액 + 배송비
판매자 정산액 = 티켓 상품금액 + 배송비
플랫폼 수수료 = 0원
```

- **ESCROW-AMT-001** 주문 금액은 체결 시각의 티켓 단가 × 매수 + 배송비로 계산하고 `payment`와 `order`에 스냅샷한다.
  - 스냅샷 항목은 단가, 매수, 거래방식, 배송비, 총액이다. 스냅샷 이후 매물 가격이 바뀌어도 확정된 주문 금액은 바뀌지 않는다.
  - 더치 매물의 체결 시각 단가 계산식은 AP-MATCH-009가 정본이다.
  - 금액은 음이 아닌 정수 KRW다.
- **ESCROW-AMT-002** 배송비는 거래방식이 `SHIPPING`일 때 정확히 3,000원이고 `PIN`·`ONSITE`·`OTHER`는 0원인 플랫폼 고정 상수다. **이 규칙이 배송비 상수의 유일한 규범 진술이며 다른 문서는 이 ID를 참조한다.**
  - 거래방식이 여럿 가능한 매물에서 실제 주문 거래방식이 하나로 정해진 뒤에 배송비를 계산한다. 그 선택 순서는 `AP-MATCH-005`가 정본이다.
  - 판매자가 자유롭게 정할 수 있으면 정가 초과분을 배송비에 숨겨 정가 규칙(설계 §4)을 우회할 수 있으므로 배송비는 판매자 입력이 아니다. 매물 등록 요청에 배송비가 실렸을 때의 처리(§1.2 (a)에 따른 400 거절)는 `LIST-DELIV-002`가 정본이다.
- **ESCROW-AMT-003** 플랫폼 수수료는 0%이며 수수료 계산 로직, DB 컬럼, 화면 표시를 만들지 않는다.
  - 6주 데모에서 쓰지 않을 수익 정책을 미리 구현하지 않는다는 결정이다. 0으로 채워진 수수료 컬럼도 만들지 않는다 — 값이 있으면 화면과 정산 계산이 그 값을 참조하게 되어 실제로는 쓰지 않는 분기가 늘어난다.
  - 교육용 데모이므로 카드 수수료도 계산하지 않는다.
- **ESCROW-AMT-004** 판매자 정산액은 상품금액과 배송비 전액이며 구매자가 결제한 금액과 같다.
  - 배송비도 판매자에게 넘어간다. 실제로 배송 비용을 부담하는 쪽이 판매자이기 때문이다.
  - 환불도 같은 원칙으로 배송비를 포함한 결제 전액이다.

## 8. 주문 생명주기 경계

- **ESCROW-FLOW-001** 주문 생명주기(상태 전이, 자동확정, 분쟁, 정산·환불 촉발)는 자동구매·수동구매·제안가 결제 세 경로에 완전히 동일하게 적용되며 경로별 분기를 두지 않는다.
  - 세 경로가 남기는 차이는 `order.agent_id`의 유무와 `payment`가 참조하는 제공자 식별자의 종류뿐이다.
  - 따라서 자동구매 주문에도 구매자 단순 변심 취소가 없고, 수동구매 주문에도 같은 자동확정 시한과 같은 분쟁 절차가 적용된다.
- **ESCROW-FLOW-002** `REFUND_PENDING` 주문은 외부 환불 이체가 성공할 때까지 그 상태를 유지하며, 이체 성공 전에는 주문을 `CANCELLED`나 `REFUNDED`로 표시하지 않는다.
  - 원인별 종결 매핑(판매자 취소 → `CANCELLED`, 구매자 승소 → `REFUNDED`), 시작 마커, `UNKNOWN` 복구, `REVIEW_REQUIRED` 전환은 AP-ORDER-007·008이 정본이다. 이 요구사항은 그 결과가 확정되기 전 주문 측이 무엇을 하지 않아야 하는지만 규정한다.
  - 환불은 플랫폼 정산 계좌에서 구매자의 1원 인증 완료 계좌로 보내는 전액 이체이며, 원 카드 거래를 되돌리는 방식이 아니다. 구매자 인증 계좌가 없으면 `refund`는 `REQUESTED`로 보류되고 주문은 `REFUND_PENDING`에 머문다.
- **ESCROW-FLOW-003** 티켓 인수와 구매확정은 사람의 행위이며 플랫폼은 인수 여부를 자동으로 판정하지 않는다.
  - 자동화 경계는 "조건 충족 → 카드 승인 → 주문 생성 → 알림"까지다. PIN 전달, 현장 만남, 택배 수령 어느 것도 플랫폼이 관측하지 못한다.
  - 그래서 주문을 종결시키는 장치는 사람의 구매확정과 시간 기반 자동확정 둘뿐이고, 그 사이의 이견은 사람(관리자)이 증빙을 보고 판정한다.
  - 판매자의 `TICKET_SENT` 표시를 인수의 증거로 쓰지 않는 것도 같은 이유다.

## 9. 인수 조건

| ID | Given | When | Then |
|---|---|---|---|
| AC-ESCROW-BUY-001 | `AVAILABLE`인 2매 매물과 그 판매자, 다른 구매자 | 구매자가 2매 즉시 구매를 요청하고, 별도로 판매자가 자기 매물 구매를 요청하고, 또 별도로 1매만 구매를 시도 | 구매자 요청은 일반 카드 결제 승인 1회로 `order` 1건 생성, 판매자 요청은 409 상태 충돌이고 `payment` 미생성, 부분 구매는 기능 부재로 404 |
| AC-ESCROW-BUY-002 | `ACCEPTED` 제안으로 예약된 매물, 제안자 A와 제3자 B | A가 제안 단가로 결제하고, 같은 시각 B도 결제를 시도하며, 예약 만료 후 A가 다시 결제를 시도 | A의 결제만 성립해 `order.price`가 매물 공개가격이 아닌 수락 제안 단가로 기록, B는 409 상태 충돌, 만료 후 A의 요청도 409이고 `order` 총 1건 |
| AC-ESCROW-BUY-003 | 같은 매물을 노리는 수동 구매와 매물 등록·수정 트리거 자동 매칭이 동시 도착 | 두 경로가 같은 매물 행 잠금을 경합 | 잠금을 잡지 못한 수동 구매는 바뀐 상태를 확인하고 409로 종료, 카드 승인 0회, `payment`·`order` 미생성, 진 쪽에 알림 0건 (승패 규칙은 AP-MATCH-008) |
| AC-ESCROW-BUY-004 | 승인 성공 응답을 받은 수동구매 결제 1건 | 결과 트랜잭션 커밋 | 한 트랜잭션에서 `payment SUCCEEDED`·`order PAID`·`listing SOLD` 기록, `order.agent_id`는 NULL, 카드번호 전체와 CVC는 어디에도 저장되지 않음 |
| AC-ESCROW-BUY-005 | 수동구매 승인 호출이 타임아웃 | 결과 트랜잭션 커밋 | `payment`는 `UNKNOWN` 기록 후 같은 트랜잭션에서 `REVIEW_REQUIRED`, `listing PAYMENT_PENDING` 유지, `order` 0건, 이력 조회 0회, 재승인 0회, 구매자에게 확인 대기 안내 알림 1건 |
| AC-ESCROW-STATE-001 | `order PAID` 1건 | 판매자가 티켓 전송을 표시하고, 구매자가 같은 표시를 시도 | 판매자 호출로 `order TICKET_SENT`, 구매자 호출은 403 권한 없음, `settlement` 0건, 판매자 계좌 입금 없음 |
| AC-ESCROW-STATE-002 | `order PAID` 1건, `order TICKET_SENT` 1건, `order CONFIRMED` 1건 | 각 주문의 구매자가 구매확정을 요청하고, 별도로 판매자와 제3자가 `PAID` 주문의 확정을 시도 | 앞 두 건만 성립해 AP-ORDER-002가 규정한 트랜잭션이 실행되고 정산액은 상품금액 + 배송비 전액, `CONFIRMED` 건은 409, 판매자·제3자 호출은 403 |
| AC-ESCROW-STATE-003 | 확정 시한이 지난 `PAID` 주문, `TICKET_SENT`를 방금 표시했으나 시한이 지난 주문, `DISPUTED` 주문 | 자동확정 스케줄러 동작 | 앞 두 건은 구매자 확정과 동일한 주문 측 결과(`CONFIRMED` + `settlement REQUESTED`)를 얻고 시한 판정은 AP-ORDER-003을 따르며, `DISPUTED` 건은 스캔 대상에서 빠져 상태 유지에 `settlement` 0건 |
| AC-ESCROW-STATE-004 | `order PAID`인 자동구매 주문과 수동구매 주문 | 각 구매자가 단순 변심 취소를 요청 | 두 건 모두 기능 부재로 404, `order PAID` 유지, `refund` 0건 |
| AC-ESCROW-STATE-005 | `order PAID`인 주문과 `order TICKET_SENT`인 주문 | 각 판매자가 취소를 요청하고, `PAID` 주문에는 구매자도 취소를 시도 | `PAID` 건의 판매자 요청만 성립해 AP-ORDER-005가 규정한 트랜잭션이 실행되고 환불액은 배송비 포함 결제 전액, `TICKET_SENT` 건은 409, 구매자 요청은 기능 부재로 404, 신뢰도 불이익용 별도 컬럼·이력 행 0건이고 노출은 `ACC-PROF-005`의 집계로만 이뤄짐 |
| AC-ESCROW-STATE-006 | 자동확정 시각 전의 `order TICKET_SENT` | 구매자가 분쟁을 접수하고 이후 자동확정 스케줄러가 동작 | `order DISPUTED`, `dispute OPEN` 1건, 자동확정 대상에서 제외, `settlement` 0건, 이 상태에서의 구매확정·판매자 취소 요청은 409 |
| AC-ESCROW-STATE-007 | `order DISPUTED` 2건 | 관리자가 각각 `BUYER_WON`과 `SELLER_WON`으로 판정 | `BUYER_WON` 건은 `order REFUND_PENDING` + `refund REQUESTED`, `SELLER_WON` 건은 `order CONFIRMED` + `settlement REQUESTED`, 두 건 모두 전액이고 부분 금액 필드 없음 |
| AC-ESCROW-STATE-008 | `order CONFIRMED`, `order CANCELLED`, `order REFUNDED` 각 1건과 `order PAID` 1건 | 종결 주문에 임의 전이를 요청하고, `PAID` 주문에 낡은 `version`으로 전이를 요청 | 종결 주문의 모든 전이 요청은 409 상태 충돌, 낡은 `version` 요청은 409 버전 충돌, 네 건 모두 상태 불변 |
| AC-ESCROW-DISPUTE-001 | `order TICKET_SENT` 1건, 그 주문의 `OPEN` 분쟁 1건, 그리고 자동확정 시각이 지난 다른 주문 | 구매자가 같은 주문에 분쟁을 추가 접수하고, 판매자가 접수를 시도하며, 시한이 지난 주문에도 접수를 시도 | 세 요청 모두 거부 — 중복 접수 409, 판매자 접수는 §1.2 (c)에 따라 403이고 존재를 숨기는 404가 아님, 시한 초과 409 — 이고 `dispute` 총 1건 유지 |
| AC-ESCROW-DISPUTE-002 | 자동확정 전 `order PAID` | 사유 없이, 목록 밖 사유로, 설명 없이 각각 접수하고 마지막으로 `FALSE_ADJACENCY` + 설명으로 접수 | 앞 세 요청은 422 값 검증 실패이고 `dispute` 미생성, 마지막 요청만 `dispute OPEN` 1건에 사유 1개와 설명 저장 |
| AC-ESCROW-DISPUTE-003 | 자동확정 전 `order PAID` | 4장 첨부로 접수하고, 6MB 이미지 1장으로 접수하고, 3MB 이미지 3장으로 접수 | 앞 두 요청은 422이고 디스크에 파일 0건, 마지막 요청만 성공해 이미지 3건이 로컬 디스크에 저장되고 DB에 경로·원본명·MIME 타입·크기 각 3행 기록 |
| AC-ESCROW-DISPUTE-004 | `dispute OPEN` 1건 | 일반 사용자가 판정을 시도한 뒤 관리자가 `BUYER_WON`으로 판정하고, 이어서 같은 분쟁을 `SELLER_WON`으로 재판정 시도 | 일반 사용자 호출 403, 관리자 판정으로 같은 트랜잭션에서 `dispute RESOLVED` + `resolution BUYER_WON` + 주문 전이 기록, 재판정 요청은 409이고 판정 불변 |
| AC-ESCROW-DISPUTE-005 | `dispute OPEN` 1건과 자동확정으로 `CONFIRMED`가 된 주문 1건 | 부분환불 금액을 지정해 판정을 시도하고, 상담 요청을 시도하며, `CONFIRMED` 주문에 분쟁을 접수 | 부분환불 금액 필드가 존재하지 않아 400 형식 오류, 상담은 기능 부재로 404, `CONFIRMED` 주문 접수는 409, 세 경우 모두 `refund` 0건 |
| AC-ESCROW-AMT-001 | 단가 50,000원·2매·거래방식 `SHIPPING`으로 체결되는 매물 | 결제 승인 성공 후 매물 가격이 변경됨 | `payment`와 `order`에 단가 50,000·매수 2·배송비 3,000·총액 103,000과 거래방식이 스냅샷되고, 이후 가격 변경에도 불변 |
| AC-ESCROW-AMT-002 | 거래방식이 각각 `SHIPPING`·`PIN`·`ONSITE`·`OTHER`인 주문 4건과 배송비를 지정하려는 판매자 | 각 주문의 금액을 계산하고 판매자가 매물 등록에서 배송비 입력을 시도 | `SHIPPING` 건만 배송비 3,000원이고 나머지 3건은 0원, 판매자가 지정한 값은 어떤 주문 금액에도 반영되지 않으며 그 요청 자체는 `LIST-DELIV-002`에 따라 400 형식 오류로 거절됨 |
| AC-ESCROW-AMT-003 | 총액 103,000원인 `CONFIRMED` 주문 | 정산액을 계산하고 주문·정산 화면을 조회 | 수수료 컬럼과 수수료 표시 항목이 스키마·응답 어디에도 없고, 정산액에서 차감되는 수수료와 카드 수수료가 0건 |
| AC-ESCROW-AMT-004 | 상품금액 100,000원 + 배송비 3,000원으로 결제된 주문 | 구매확정으로 정산이 요청되고, 별도의 동일 조건 주문이 판매자 취소로 환불됨 | 정산액 103,000원이 판매자 인증 계좌 대상으로 기록되고, 환불액도 103,000원 전액으로 구매자 인증 계좌 대상으로 기록 |
| AC-ESCROW-FLOW-001 | 같은 공연·같은 금액의 자동구매 주문 1건과 수동구매 주문 1건 | 두 주문에 티켓 전송 표시, 분쟁 접수, 자동확정을 각각 동일하게 시도 | 두 주문이 같은 전이와 같은 시한을 따르고, 유일한 차이는 `order.agent_id`가 non-null / NULL이라는 점뿐 |
| AC-ESCROW-FLOW-002 | `order REFUND_PENDING`과 `refund REQUESTED` 1건 | 외부 이체가 아직 확정되지 않은 상태에서 주문을 조회하고, 이후 이체가 성공 | 확정 전에는 `order REFUND_PENDING` 유지이고 종결 상태 표시 없음, 이체 성공 후에만 원인에 따라 `CANCELLED` 또는 `REFUNDED`로 종결 (종결 매핑은 AP-ORDER-007) |
| AC-ESCROW-FLOW-003 | 티켓을 실제로 수령했지만 구매확정을 누르지 않은 구매자 | 공연 시작 24시간 전까지 대기 | 플랫폼이 수령 사실을 자동 감지해 확정하는 동작이 0건이고, 주문은 자동확정 시각까지 `PAID` 또는 `TICKET_SENT`에 머무름 |

## 10. 미결 사항

원본 설계 문서에 명시적 근거가 없어 이 문서에서 확정한 가정이다.

1. **자동확정 기준 시각**: 설계 §11.1의 "공연 시작"을 주문이 지목하는 회차(`performance_session`)의 시작시각으로 해석했다. 매물은 하나의 회차를 지목하므로 주문 단위로 기준 시각이 유일하게 정해진다. 회차 행은 어떤 카탈로그 작업으로도 삭제되지 않으므로(`PERF-SESSION-006`) 이미 확정된 주문의 기준 시각이 사후에 사라지지 않는다.
2. **자동확정 스캔 주기**: 자동확정 스케줄러는 1분 주기로 대상 주문을 스캔한다. 더치 틱 스케줄러와 같은 주기를 써서 스케줄러 종류를 늘리지 않았다.
3. **주문당 `OPEN` 분쟁 1건 제한**: 설계 §11.3은 분쟁 개수를 언급하지 않는다. 판정이 승소·패소 두 갈래뿐이고 주문 하나의 결말도 하나이므로 동시에 열린 분쟁을 하나로 제한했다.
4. **증빙 이미지 허용 MIME 타입**: 가정이 아니라 이미 확정된 규칙의 적용이다. 설계 §13.1과 `OFFER-CHAT-005`가 이미지 첨부를 JPEG와 PNG로 고정했고, 분쟁 증빙도 같은 로컬 디스크 저장 경로를 쓰므로 같은 허용 목록(`image/jpeg`, `image/png`)을 그대로 적용한다.
5. **더치 매물 구매 요청의 화면 단가 대조(`ESCROW-BUY-001`)**: 설계 문서에 없는 규칙을 이 문서가 만들었다. 더치 단가는 시간의 함수라 사용자가 본 가격과 체결 직전 계산값이 다를 수 있는데, 원본은 그 불일치를 어떻게 다룰지 적지 않았다. 구매 요청에 화면 단가를 실어 불일치 시 승인 전에 값 검증 실패로 거부하는 것으로 확정했다. 근거: 사용자가 보지 않은 가격으로 카드가 승인되는 것이 데모에서 가장 나쁜 결말이고, 대조는 요청 필드 하나로 끝난다.
