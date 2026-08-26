# Automatic Purchase Design Artifacts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Derive a consistent functional requirements document, ERD, API specification, and sequence diagrams for GETIT's card-based automatic purchase subsystem.

**Architecture:** Treat `docs/superpowers/specs/2026-08-25-getit-design.md` as the sole source of truth. Build the artifacts in dependency order—requirements, data model, APIs, then sequences—and finish with a cross-document traceability check so states, field names, and failure behavior remain identical.

**Tech Stack:** Markdown, Mermaid ER/sequence diagrams, OpenAPI-style HTTP examples, MySQL 8 semantics, Spring Boot/JPA terminology, SSAFY educational financial API

**Spec:** `docs/superpowers/specs/2026-08-25-getit-design.md`

## Global Constraints

- Project scope is a 6-week SSAFY team demo using Spring Boot, JPA, MySQL, and React.
- Do not introduce Redis, Kafka, a separate batch server, or a GETIT wallet.
- Automatic purchase uses an SSAFY recurring-payment registration and immediate card charge; GETIT stores no full card number or CVC.
- External financial calls run outside DB transactions and use a unique institution transaction ID.
- Matching order is `listing.created_at, listing.id`, then `agent.created_at, agent.id`.
- A card failure ends the agent as `PAYMENT_FAILED`. An ambiguous card result leaves listing and agent `PAYMENT_PENDING` and changes only payment to `REVIEW_REQUIRED` after two minutes. Settlement and refund may independently become `REVIEW_REQUIRED` after unresolved `UNKNOWN` reconciliation.
- Seller settlement goes to a verified linked account; refunds transfer the full paid amount from the platform settlement account to the buyer's verified linked account. Card-transaction cancel is never used (provider cancel requires stored card number/CVC, subscription payments return no cancelable transaction id, and billed transactions cannot be canceled — see `docs/integrations/ssafy-card-payment-contract.md`). A refund without a buyer verified account stays `REQUESTED` until the buyer links one.
- Platform fee is 0%, shipping is a fixed 3,000 KRW only when `SHIPPING` is selected.
- Preserve all unrelated workspace changes and commit only the artifact files named by each task.

## Frozen Contracts

### Ownership and state manifests

```text
payment_method = ACTIVE, REVOKED
listing = AVAILABLE, RESERVED, PAYMENT_PENDING, SUSPENDED_BY_POLICY, SOLD
agent = ACTIVE, PAYMENT_PENDING, DONE, PAYMENT_FAILED,
        PAYMENT_METHOD_INVALID, CANCELLED, EXPIRED
payment = REQUESTED, UNKNOWN, SUCCEEDED, FAILED, REVIEW_REQUIRED, CANCELLED
order = PAID, TICKET_SENT, CONFIRMED, REFUND_PENDING,
        CANCELLED, DISPUTED, REFUNDED
settlement = REQUESTED, UNKNOWN, SUCCEEDED, FAILED, REVIEW_REQUIRED
refund = REQUESTED, UNKNOWN, SUCCEEDED, FAILED, REVIEW_REQUIRED
financial_operation = PREPARED, STARTED, UNKNOWN, SUCCEEDED, FAILED, REVIEW_REQUIRED
seller_status = ACTIVE, TEMPORARILY_SUSPENDED, PERMANENTLY_SUSPENDED
```

For card-payment ambiguity, only `payment` becomes `REVIEW_REQUIRED`; its `listing` and `agent` remain `PAYMENT_PENDING`. Settlement and refund may independently become their own `REVIEW_REQUIRED` after unresolved reconciliation.

### Canonical enums and values

- Storage/API delivery enums: `PIN`, `ONSITE`, `SHIPPING`, `OTHER`.
- Seat type: `RESERVED`, `STANDING`; listing type: `NORMAL`, `DUTCH`.
- Price-offer status: `PENDING`, `ACCEPTED`, `PAID`, `REJECTED`, `WITHDRAWN`, `EXPIRED`.
- Dispute reason: `TICKET_NOT_DELIVERED`, `TICKET_INFO_MISMATCH`, `FALSE_ADJACENCY`, `UNUSABLE_OR_DUPLICATE_TICKET`, `FALSE_FACE_VALUE`, `OTHER`.
- Dispute status: `OPEN`, `RESOLVED`; resolution: `BUYER_WON`, `SELLER_WON`.
- Seller violation type: `FALSE_ADJACENCY`.
- Seller status (`user.seller_status`): `ACTIVE`, `TEMPORARILY_SUSPENDED`, `PERMANENTLY_SUSPENDED`. `sell_suspended_until` is non-null only for temporary suspension; permanent suspension has no end timestamp.
- Adjacency is valid only for `RESERVED` listings with quantity at least 2. `STANDING` never participates. Every ticket must share session, floor, zone, and row; seat numbers must be present and duplicate-free but need not be numerically consecutive because the seller attests adjacency.
- A confirmed `FALSE_ADJACENCY` violation suspends the seller for 7 days on the first violation, 30 days on the second, and permanently on the third. All AVAILABLE listings become `SUSPENDED_BY_POLICY`; after a temporary suspension expires, the seller must reactivate listings manually.
- UI labels: `PIN`, `현장`, `배송`, `기타`.
- Delivery intersection order: `PIN → ONSITE → SHIPPING → OTHER`.
- Shipping fee: exactly 3,000 KRW for `SHIPPING`, otherwise 0 KRW.
- Currency amounts: non-negative integer KRW.
- Timestamps: ISO-8601 with `+09:00` API offsets; MySQL `DATETIME(6)` stores normalized UTC and the application converts with `Asia/Seoul`.
- Primary keys: `BIGINT` auto-increment, except external and idempotency identifiers which are `VARCHAR`.

### Matching contract

- Triggers: listing registration/modification, offer reservation expiry/cancel, Dutch price drop, agent activation, and periodic AVAILABLE-listing recovery.
- Listing-triggered matching orders candidates by `agent.created_at, agent.id`.
- Agent-triggered and recovery matching orders listings by `listing.created_at, listing.id`, then reapplies agent priority for each listing.
- SQL prefilter: same performance, optional session, exact quantity, `max_unit_price >= current_unit_price`, agent `ACTIVE`, listing `AVAILABLE`.
- Detailed checks: seat type/grade, floor, front-number limit, seller-attested adjacency, delivery intersection, seller trust score.
- Buyer NULL means allow all; a seller NULL for a required matched attribute means mismatch.
- Multi-select JSON conditions are never SQL NULL: `[]` means unrestricted and a non-empty array means any-of. Nullable `seat_type`, `session_id`, `max_front_number`, and `min_seller_trust_score` mean unrestricted; `adjacent_only=false` means unrestricted.
- `max_front_number` compares seat numbers for `RESERVED` and entry numbers for `STANDING`.
- Acquire `listing FOR UPDATE` before conditional `agent ACTIVE → PAYMENT_PENDING` claim.
- Listing-triggered agent matching wins a concurrent manual-purchase attempt according to that listing-row-lock order.
- Dutch price is calculated at match time and copied into `payment` and `order`.

### API contract

- Authentication: `Authorization: Bearer <access-token>`.
- A `USER` accesses only owned resources; `ADMIN` accesses reconciliation and dispute-resolution endpoints.
- Pagination: cursor-based, default 20, maximum 100.
- Mutation concurrency: integer `version`; mismatch returns HTTP 409 `VERSION_CONFLICT`; success increments `version`.
- Financial mutations require `Idempotency-Key`. Persist its request fingerprint and response; replay the original response for the same payload and return HTTP 409 `IDEMPOTENCY_KEY_REUSED` for a different payload.
- Idempotency scope is `(authenticated user, method, path, resource)`. Fingerprint method, path, and body; persist the original user-safe status, headers, and response body and replay it before version/state checks.
- New mutable rows start at version 0. Payment-method, agent, order, and dispute mutations require `version`; commands that create settlement or refund require both `version` and `Idempotency-Key`.
- Error statuses: 400 malformed, 401 unauthenticated, 403 forbidden, 404 absent, 409 state/version/idempotency conflict, 422 domain validation, 429 throttled, 5xx server/provider failure.
- Provider raw payloads, full card numbers, CVC, institution credentials, and internal subscription identifiers never appear in user-facing responses.
- `provider_request_id` is a GETIT-generated immutable UUID identifying one financial operation. `institution_tx_id` is the provider envelope ID sent on the original authorization and is never reused. Every history or cancellation call uses a fresh provider-required institution transaction ID while carrying the provider's documented original-transaction lookup/cancellation identifier. `provider_transaction_id` stores that returned identifier when found.
- Before the first authorization call, persist `provider_request_id`, the authorization's `institution_tx_id`, and `provider_request_started_at` in a committed transaction. Once `provider_request_started_at` is non-null, every retry or restart performs history lookup only and must never call authorization again. If lookup cannot distinguish “not called” from “lost response”, retain the operation for reconciliation and ultimately `REVIEW_REQUIRED`; do not trade safety for an automatic retry.
- Settlement and refund use the same durable fields and rule: both are account transfers from the platform settlement account; persist their internal request ID, original-call institution transaction ID, and request-start time in a committed marker before the external transfer; after the marker exists, recovery uses history lookup only and never issues a second transfer.
- Every provider-changing call—including subscription register/update/cancel and one-won account verification—first creates a durable `financial_operation` marker. It stores owner, operation type, internal request ID, original-call institution transaction ID, start time, provider transaction ID, and status. After start, retry uses a verified provider lookup/idempotency mechanism only; if Task 1 cannot prove recovery without repeating the mutation, verdict is STOP.
- `financial_operation.owner_type` is one of `PAYMENT_METHOD`, `LINKED_ACCOUNT`, `PAYMENT`, `SETTLEMENT`, `REFUND`. `operation_type` is one of `SUBSCRIPTION_REGISTER`, `SUBSCRIPTION_UPDATE`, `SUBSCRIPTION_CANCEL`, `ACCOUNT_AUTH_OPEN`, `ACCOUNT_AUTH_CHECK`, `CARD_AUTHORIZE`, `ACCOUNT_TRANSFER`, `HISTORY_LOOKUP` (refunds use `ACCOUNT_TRANSFER` with `owner_type = REFUND`; there is no card-cancel operation). Original mutations have null `parent_operation_id`; every lookup/cancel/recovery operation references the original through non-null `parent_operation_id` and uses a fresh institution transaction ID.
- Financial-operation transitions are `PREPARED → STARTED → SUCCEEDED|FAILED|UNKNOWN`, `UNKNOWN → SUCCEEDED|FAILED|REVIEW_REQUIRED`, and `REVIEW_REQUIRED → SUCCEEDED|FAILED` by an administrator. Only PREPARED may issue the original mutation; STARTED and later may only create a child lookup/cancel operation permitted by the owner workflow.
- Task 1 must prove CAP-11 as an application-level at-most-once contract, not provider same-ID replay: GETIT never resends authorization with the same or a new envelope ID after the durable start marker, and provider history can correlate the original operation. If correlation is absent or undocumented, the exact verdict is STOP.

### Canonical agent schema decision

Indexed scalar conditions are typed columns, not JSON: `performance_id`, nullable `session_id`, `max_unit_price`, `quantity`, `payment_method_id`, nullable `seat_type`, nullable `max_front_number`, `adjacent_only`, nullable `min_seller_trust_score`, `expires_at`, `status`, `created_at`, and `version`. Multi-select `seat_grades`, `floors`, and `delivery_methods` are JSON arrays. This is the canonical interpretation of the source spec's “조건(JSON 포함)”.

### SDD task-isolation contract

- The controller runs `sdd-workspace` once, creates the plan ledger, and performs the task-pair preflight table before Task 1.
- The controller generates a fresh `task-brief` for each task. The brief is the implementer's requirements and includes the paths listed in that task, the Frozen Contracts, prior committed artifact paths, any ledger rulings, and the report-file path.
- Implementers read the brief first, do not read the entire plan, do not spawn subagents, and modify only their task's declared files.
- Tasks execute serially. Tasks 2–6 receive the committed outputs of all preceding tasks explicitly.
- Every task ends with an implementer report, task-scoped review package, independent Luna Max review, and correction loop before the next task begins.
- User-selected routing for this plan (2026-08-26 변경): every implementer, task reviewer, and the final whole-artifact reviewer is a Claude subagent dispatched with `model: opus` (Opus 5). The originally named `gpt-5.6-luna` is unavailable in this environment.

---

### Task 1: SSAFY Card-Payment Capability Preflight

**Files:**
- Create: `docs/integrations/ssafy-card-payment-contract.md`
- Read: `/mnt/c/Users/SSAFY/.codex/attachments/4dc657ab-04c4-4fdd-bf18-6c86237575b7/pasted-text.txt`
- Read: the official SSAFY request/response documentation for the endpoints named below

**Interfaces:**
- Consumes: The authoritative SSAFY financial API documentation.
- Produces: A verified provider-field contract and a PASS/STOP capability verdict consumed by every later task.

- [ ] **Step 1: Create the integration documentation directory and contract skeleton**

```bash
mkdir -p docs/integrations
```

```markdown
# SSAFY 카드 자동결제 연동 계약

## 검증 대상 API
## 인증·공통 헤더
## 정기결제 등록
## 정기결제 즉시 결제
## 정기결제 이력 조회
## 카드 결제 취소
## 기관거래고유번호와 중복 방지
## GETIT 매핑
## Capability verdict
```

- [ ] **Step 2: Record exact provider contracts**

For each endpoint below, copy its official URL, method, required headers, request fields, success response fields, failure response fields, transaction identifier, and lookup/cancellation identifier into a table. Do not copy card secrets into examples.

```text
POST /edu/creditCard/subscriptionPayment
POST /edu/creditCard/paySubscriptionNow
POST /edu/creditCard/inquireSubscriptionHistory
POST /edu/creditCard/updateSubscription
POST /edu/creditCard/cancelSubscription
POST /edu/creditCard/createCreditCardTransaction
POST /edu/creditCard/inquireCreditCardTransactionList
POST /edu/creditCard/deleteTransaction
POST /edu/demandDeposit/updateDemandDepositAccountTransfer
POST /edu/demandDeposit/inquireTransactionHistory
POST /edu/accountAuth/openAccountAuth
POST /edu/accountAuth/checkAuthCode
```

- [ ] **Step 3: Verify all load-bearing capabilities**

Record PASS or FAIL with cited provider fields for:

```text
CAP-01 recurring-card registration returns a reusable identifier
CAP-02 immediate payment accepts an arbitrary per-request KRW amount
CAP-03 history lookup can reconcile an ambiguous request
CAP-04 refund transfer to the buyer's verified account is executable and reconcilable via transfer history without repeating the transfer
CAP-05 an institution transaction ID can be persisted and correlated
CAP-06 repeated lookup does not create another charge
CAP-07 subscription registration/update/cancellation supports lost-response correlation or provider idempotency without repeating a mutation
CAP-08 ordinary card payment returns a persistent transaction identifier for reconciliation
CAP-09 verified-account transfer and transfer-history lookup support settlement reconciliation
CAP-10 one-won account verification supports the linked-account prerequisite and lost-response recovery without repeating the transfer
CAP-11 GETIT can enforce application-level at-most-once authorization: after its durable request-start marker it never resends authorization, and provider history can correlate the original operation without reusing an institution transaction ID
```

- [ ] **Step 4: Enforce the stop gate**

The final section must contain exactly one of:

```text
VERDICT: PASS — proceed with Tasks 2–6.
VERDICT: STOP — payment boundary redesign required before Task 2.
```

If any capability is FAIL or undocumented, use `VERDICT: STOP`, commit the evidence, and stop execution without generating downstream artifacts.

- [ ] **Step 5: Validate and commit the provider contract**

```bash
set -euo pipefail
for id in CAP-01 CAP-02 CAP-03 CAP-04 CAP-05 CAP-06 CAP-07 CAP-08 CAP-09 CAP-10 CAP-11; do
  rg "^$id .*(PASS|FAIL)$" docs/integrations/ssafy-card-payment-contract.md | awk 'END { exit NR == 1 ? 0 : 1 }'
done
rg '^VERDICT: (PASS|STOP)' docs/integrations/ssafy-card-payment-contract.md | awk 'END { exit NR == 1 ? 0 : 1 }'
git add docs/integrations/ssafy-card-payment-contract.md
git commit -m "docs: verify SSAFY automatic card payment contract"
```

The controller reads the committed verdict before generating Task 2's brief. Dispatch Task 2 only when the exact line `VERDICT: PASS — proceed with Tasks 2–6.` exists. A missing capability, any FAIL, or a STOP verdict terminates the run after Task 1.

---

### Task 2: Automatic Purchase Functional Requirements

**Files:**
- Create: `docs/requirements/automatic-purchase-requirements.md`
- Read: `docs/superpowers/specs/2026-08-25-getit-design.md`
- Read: `docs/integrations/ssafy-card-payment-contract.md`

**Interfaces:**
- Consumes: The authoritative design §§1–15 and a PASS provider contract from Task 1.
- Produces: The frozen requirement manifest referenced by Tasks 3–6.

- [ ] **Step 0: Create the artifact directory**

```bash
mkdir -p docs/requirements
```

- [ ] **Step 1: Create the document skeleton and scope**

```markdown
# 자동구매 기능 요구사항 정의서

## 1. 목적과 범위
조건 등록부터 카드 자동결제 결과 확정, 실패 복구, 알림까지를 정의한다.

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
## 4. 등록·수정·종료 요구사항
## 5. 매칭 요구사항
## 6. 카드 결제·복구 요구사항
## 7. 알림 요구사항
## 8. 정산·환불 연계 요구사항
## 9. 비기능 요구사항
## 10. 인수 조건
```

- [ ] **Step 2: Freeze the requirement manifest**

Create this manifest before prose. Preserve every ID and normative rule verbatim; downstream artifacts may use only these IDs.

```markdown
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
```

- [ ] **Step 3: Write registration and lifecycle requirements**

Add atomic requirements including these exact rules:

```markdown
- **AP-REG-001** 구매자는 ACTIVE 상태의 본인 자동결제 카드, 공연, 장당 최대가격, 매수, 만료시각을 지정해야 한다.
- **AP-REG-002** 등록 시 카드 한도나 결제 가능 금액을 조회하지 않는다.
- **AP-REG-003** 만료시각은 현재부터 최대 24시간이며 공연 마지막 회차 시작시각을 넘지 않는다.
- **AP-REG-004** ACTIVE 상태의 수정·연장은 created_at과 version을 갱신한다.
- **AP-REG-005** PAYMENT_PENDING 및 종결 상태는 수정·연장·취소를 거부한다.
- **AP-REG-006** 일시정지·자동 연장·자동 재생성은 제공하지 않으며, 사용자 호출 재생성은 AP-REG-007로만 수행한다.
- **AP-REG-007** 본인 소유 ACTIVE 자동결제 카드로 조건을 복사해 새 id, created_at, version 0의 에이전트를 생성한다.
- **AP-REG-008** 결제수단 등록·수정·해지와 계좌 인증은 외부 호출 전에 financial_operation 시작 마커를 커밋한다. 시작 후에는 제공자 조회·멱등 기능으로만 복구하고 mutation을 반복하지 않는다. 결제수단 해지는 연결된 ACTIVE 에이전트를 PAYMENT_METHOD_INVALID로 종료하고 PAYMENT_PENDING 에이전트는 결제 결과 확정 뒤 해지한다.
```

- [ ] **Step 4: Write matching and payment requirements**

Document SQL-filtered candidate selection, detailed matching, seller-attested adjacency, delivery-method intersection, conditional agent claim, listing claim, payment snapshot, and all success/failure/unknown transitions. Include:

```markdown
- **AP-MATCH-005** 연석 조건은 RESERVED·2매 이상에만 적용한다. 모든 좌석은 같은 회차·층·구역·열이고 번호가 존재하며 중복되지 않아야 하지만, 번호의 산술적 연속성은 요구하지 않고 판매자 표기를 신뢰한다. STANDING에는 연석 조건을 적용하지 않는다.
- **AP-ORDER-006** 허위 연석 분쟁이 구매자 승소로 확정되면 1·2·3회 위반에 각각 판매 7일 정지·30일 정지·영구 정지를 적용하고 AVAILABLE 매물을 SUSPENDED_BY_POLICY로 바꾼다. 진행 중 주문과 이미 예약된 가격제안은 취소하지 않는다. 별도 벌금·보증금·지갑 차감·추가 금전 공제는 없으며 trust_score도 직접 차감하지 않는다. 임시 정지 종료 후 판매자가 기존 매물을 직접 재활성화한다.
```

```markdown
- **AP-PAY-001** 선점 트랜잭션은 listing과 agent를 PAYMENT_PENDING으로 바꾸고 payment REQUESTED를 저장한다.
- **AP-PAY-002** 선점 커밋 뒤 provider_request_id와 provider_request_started_at을 별도 커밋한 후 카드 승인 API를 한 번만 호출하며, 마커가 있으면 재시작·재시도는 이력 조회만 수행한다.
- **AP-PAY-003** 성공은 payment SUCCEEDED, order PAID, listing SOLD, agent DONE을 원자적으로 기록한다.
- **AP-PAY-004** 명확한 실패는 payment FAILED, listing AVAILABLE, agent PAYMENT_FAILED로 기록하고 다음 후보를 매칭한다.
- **AP-PAY-005** 불명확 응답은 payment UNKNOWN으로 기록하고 listing과 agent는 PAYMENT_PENDING으로 유지한다.
- **AP-PAY-006** UNKNOWN부터 5·15·30·60·120초에 이력을 조회한다.
- **AP-PAY-007** 120초 후 payment만 REVIEW_REQUIRED로 바꾸고 재승인하지 않는다.
- **AP-PAY-008** 승인 후 로컬 확정 실패는 확정 재시도 후에만 구매자 계좌 환불 이체 보상을 수행한다.
- **AP-PAY-009** institution transaction ID·내부 provider request ID·scoped idempotency tuple과 order의 listing/payment 및 non-null agent가 유일하다.
- **AP-PAY-010** 수동·가격제안 구매는 일반 카드 결제, 자동구매는 정기결제 즉시 결제를 사용한다.
```

- [ ] **Step 5: Add one-to-one acceptance criteria tables**

For every manifest ID, add exactly one `AC-<requirement ID>` Given/When/Then row containing expected database states, external-call count, notification result, and authorization result. Cover concurrent buyers, concurrent listings selecting one agent, Dutch snapshots, card failure, lost approval response, revocation, expiry race, settlement/refund, dispute, idempotency replay, SMS failure, and restart recovery.

- [ ] **Step 6: Validate requirement completeness**

Run with exact, anchored primary-manifest and acceptance-row checks:

```bash
set -euo pipefail
rg -n "AP-(REG|MATCH|PAY|REC|NOTIFY|TEST)-[0-9]{3}" docs/requirements/automatic-purchase-requirements.md
rg -n "AP-ORDER-[0-9]{3}" docs/requirements/automatic-purchase-requirements.md
awk -F'|' '
  $2 ~ /^ AP-(REG|MATCH|PAY|REC|NOTIFY|ORDER|TEST)-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ | $/,"",id); manifest[id]++ }
  $2 ~ /^ AC-AP-(REG|MATCH|PAY|REC|NOTIFY|ORDER|TEST)-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ AC-| $/,"",id); acceptance[id]++ }
  END { for (id in manifest) { count++; if (manifest[id] != 1 || acceptance[id] != 1) exit 1 } for (id in acceptance) if (!(id in manifest)) exit 1; exit count == 45 ? 0 : 1 }
' docs/requirements/automatic-purchase-requirements.md
for id in AP-REG-001 AP-REG-002 AP-REG-003 AP-REG-004 AP-REG-005 AP-REG-006 AP-REG-007 AP-REG-008 AP-MATCH-001 AP-MATCH-002 AP-MATCH-003 AP-MATCH-004 AP-MATCH-005 AP-MATCH-006 AP-MATCH-007 AP-MATCH-008 AP-MATCH-009 AP-PAY-001 AP-PAY-002 AP-PAY-003 AP-PAY-004 AP-PAY-005 AP-PAY-006 AP-PAY-007 AP-PAY-008 AP-PAY-009 AP-PAY-010 AP-REC-001 AP-REC-002 AP-REC-003 AP-NOTIFY-001 AP-NOTIFY-002 AP-NOTIFY-003 AP-ORDER-001 AP-ORDER-002 AP-ORDER-003 AP-ORDER-004 AP-ORDER-005 AP-ORDER-006 AP-ORDER-007 AP-ORDER-008 AP-TEST-001 AP-TEST-002 AP-TEST-003 AP-TEST-004; do
  rg -F "| $id |" docs/requirements/automatic-purchase-requirements.md | awk 'END { exit NR == 1 ? 0 : 1 }'
  rg -F "| AC-$id |" docs/requirements/automatic-purchase-requirements.md | awk 'END { exit NR == 1 ? 0 : 1 }'
done
if rg -n "TB[D]|TO[D]O|미정|추후 결정" docs/requirements/automatic-purchase-requirements.md; then exit 1; fi
```

Expected: requirement IDs are present; the placeholder scan returns no output.

- [ ] **Step 7: Commit the functional requirements**

```bash
git add docs/requirements/automatic-purchase-requirements.md
git commit -m "docs: add automatic purchase requirements"
```

---

### Task 3: Automatic Purchase ERD

**Files:**
- Create: `docs/erd/automatic-purchase-erd.md`
- Read: `docs/superpowers/specs/2026-08-25-getit-design.md`
- Read: `docs/integrations/ssafy-card-payment-contract.md`
- Read: `docs/requirements/automatic-purchase-requirements.md`

**Interfaces:**
- Consumes: Frozen contracts, provider fields, and requirement IDs from Tasks 1–2.
- Produces: Canonical entity and column names used by Tasks 4–5.

- [ ] **Step 0: Create the artifact directory**

```bash
mkdir -p docs/erd
```

- [ ] **Step 1: Define the entity catalog**

Create a table describing responsibility and ownership for `user`, `performance`, `performance_session`, `linked_account`, `payment_method`, `listing`, `listing_dutch`, `agent`, `payment`, `order`, `settlement`, `refund`, `financial_operation`, `notification`, `price_offer`, `dispute`, `dispute_evidence`, `seller_violation`, and `idempotency_record`. Mark `RESERVED`/`price_offer` and disputes as shared boundaries whose complete behavior lives in the source spec.

- [ ] **Step 2: Write the Mermaid ER diagram**

Use this relationship backbone and fill every entity with concrete columns, types, PKs, FKs, and status enums from the spec:

```mermaid
erDiagram
  USER ||--o{ LISTING : sells
  USER ||--o{ PAYMENT : pays
  USER ||--o{ ORDER : buys
  PERFORMANCE ||--o{ PERFORMANCE_SESSION : schedules
  USER ||--o{ PAYMENT_METHOD : registers
  USER ||--o{ LINKED_ACCOUNT : verifies
  USER ||--o{ AGENT : creates
  PERFORMANCE_SESSION ||--o{ LISTING : contains
  LISTING ||--o| LISTING_DUTCH : configures
  PAYMENT_METHOD ||--o{ PAYMENT : charges
  LISTING ||--o{ PAYMENT : attempts
  AGENT ||--o| PAYMENT : initiates
  PAYMENT ||--o| ORDER : creates
  ORDER ||--o| SETTLEMENT : settles
  LINKED_ACCOUNT ||--o{ SETTLEMENT : receives
  ORDER ||--o| REFUND : refunds
  USER ||--o{ NOTIFICATION : receives
```

- [ ] **Step 3: Freeze the canonical column catalog**

For every entity, add a schema table with `column`, `MySQL type`, `nullable/default`, `PK/FK`, `unique/index`, `API exposure`, and `description`. Use these required fields:

```text
payment_method: id, user_id, subscription_id, issuer_code, masked_number,
                alias, status, revocation_requested_at, created_at, updated_at
agent: id, user_id, payment_method_id, performance_id, session_id,
       max_unit_price, quantity, seat_type, seat_grades JSON, floors JSON,
       max_front_number, adjacent_only, delivery_methods JSON,
       min_seller_trust_score, expires_at, status, version, created_at, updated_at
payment: id, listing_id, agent_id, buyer_id, payment_method_id, unit_price,
         quantity, shipping_fee, total_amount, institution_tx_id,
         idempotency_key, request_fingerprint, status, unknown_since,
         provider_request_id, provider_transaction_id,
         provider_request_started_at, created_at, updated_at
listing: id, seller_id, session_id, type, quantity, seat_type, seat_grade,
         floor, zone, row_no, entry_no, seat_numbers JSON,
         seller_attested_adjacent, delivery JSON, price, face_value,
         negotiable, status, reserved_buyer_id, reserved_until,
         version, created_at, updated_at
order: id, payment_id, listing_id, buyer_id, agent_id, price, quantity,
       shipping_fee, total_amount, delivery_method, status, created_at, updated_at
settlement: id, order_id, seller_id, linked_account_id, amount,
            provider_request_id, institution_tx_id, provider_transaction_id,
            provider_request_started_at, status, created_at, updated_at
refund: id, order_id, payment_id, linked_account_id, amount, provider_request_id,
        institution_tx_id, provider_transaction_id,
        provider_request_started_at, status, created_at, updated_at
dispute_evidence: id, dispute_id, file_path, original_name, mime_type, size
seller_violation: id, seller_id, dispute_id, type, sequence_no,
                  suspended_until, created_at
user: seller_status, sell_suspended_until
idempotency_record: id, owner_user_id, operation, resource_type, resource_id,
                    resource_scope_key, method, route_template, key,
                    request_fingerprint, response_status,
                    response_headers JSON, response_body JSON, created_at
financial_operation: id, owner_type, owner_id, operation_type,
                     parent_operation_id,
                     provider_request_id, institution_tx_id,
                     provider_transaction_id, request_started_at, status,
                     created_at, updated_at
```

Use `BIGINT`, `INT`, `DECIMAL(3,2)` for trust scores, `VARCHAR(n)` with provider-controlled lengths copied from Task 1, `JSON`, `BOOLEAN`, and `DATETIME(6)`. Store enums as `VARCHAR` with application validation and quote `order` in every SQL statement. Add `version` to every API-mutated resource. Persist `revocation_requested_at` so deferred revocation survives restarts. The canonical order field is `price`, matching the source spec; API `unitPrice` maps to `order.price`.

- [ ] **Step 4: Define constraints and indexes**

Document these exact constraints:

```sql
CREATE UNIQUE INDEX ux_payment_institution_tx ON payment (institution_tx_id);
CREATE UNIQUE INDEX ux_payment_provider_request ON payment (provider_request_id);
CREATE UNIQUE INDEX ux_payment_agent ON payment (agent_id);
CREATE UNIQUE INDEX ux_payment_method_subscription ON payment_method (subscription_id);
CREATE UNIQUE INDEX ux_idempotency_scope
  ON idempotency_record (owner_user_id, method, route_template, resource_scope_key, `key`);
CREATE UNIQUE INDEX ux_financial_operation_request ON financial_operation (provider_request_id);
CREATE UNIQUE INDEX ux_financial_operation_institution ON financial_operation (institution_tx_id);
CREATE UNIQUE INDEX ux_settlement_order ON settlement (order_id);
CREATE UNIQUE INDEX ux_settlement_provider_request ON settlement (provider_request_id);
CREATE UNIQUE INDEX ux_settlement_institution ON settlement (institution_tx_id);
CREATE UNIQUE INDEX ux_refund_order ON refund (order_id);
CREATE UNIQUE INDEX ux_refund_payment ON refund (payment_id);
CREATE UNIQUE INDEX ux_refund_provider_request ON refund (provider_request_id);
CREATE UNIQUE INDEX ux_refund_institution ON refund (institution_tx_id);
CREATE UNIQUE INDEX ux_order_payment ON `order` (payment_id);
CREATE UNIQUE INDEX ux_order_listing ON `order` (listing_id);
CREATE UNIQUE INDEX ux_order_agent ON `order` (agent_id);
CREATE INDEX ix_agent_candidate
  ON agent (status, performance_id, session_id, quantity, max_unit_price, created_at, id);
CREATE INDEX ix_listing_recovery ON listing (status, created_at, id);
CREATE INDEX ix_payment_recovery ON payment (status, unknown_since, updated_at);
```

MySQL permits multiple NULL values in a unique index, so `ux_order_agent` enforces one order for each non-null automatic-purchase agent while allowing many manual orders with `agent_id = NULL`. Automatic payment creation also has an application guard that rejects a second payment row for the same agent.

`payment.idempotency_key` is an internal derived identifier and is not the raw HTTP header value: derive it from the full scoped tuple or reference `idempotency_record.id`. Raw client keys are unique only through `ux_idempotency_scope`.

`resource_scope_key` is always non-null. For an existing resource it is `<resource-type>:<id>`; before a create result exists it is `CREATE:<canonical-route-template>` (for example `CREATE:/api/automatic-purchases`). Thus POST payment-method, linked-account, agent, listing-purchase, and offer-purchase requests are protected before an ID is allocated. `method` and `route_template` store canonical, not raw parameterized, values.

Settlement is one-to-one with order. Refund is one-to-one with payment (`ux_refund_payment`); `refund.order_id` is NULL only for approval-compensation refunds (no order exists), so `ux_refund_order` still enforces at most one refund per order under MySQL's multi-NULL unique semantics. `refund.linked_account_id` references the buyer's verified account and is NULL until the buyer links one; the external transfer requires it. Settlement provider request IDs and original-call institution transaction IDs are non-null; refund's are assigned in the committed marker transaction immediately before its first transfer attempt and are non-null from then on. All are unique when present; fresh lookup envelope IDs are recorded as separate `financial_operation` rows rather than overwriting the original ID.

- [ ] **Step 5: Add state transition tables**

List allowed transitions for listing, agent, payment, order, settlement, refund, payment_method, financial_operation, and `user.seller_status`. Include the actor/service allowed to perform each transition and the invariant checked before it.

- [ ] **Step 6: Validate ERD vocabulary**

Run:

```bash
rg -n "PAYMENT_PENDING|PAYMENT_FAILED|PAYMENT_METHOD_INVALID|REVIEW_REQUIRED" docs/erd/automatic-purchase-erd.md
rg -n "wallet|locked_amount|TB[D]|TO[D]O" docs/erd/automatic-purchase-erd.md
```

Expected: all current states are present; obsolete wallet terms and placeholders are absent.

- [ ] **Step 7: Commit the ERD**

```bash
git add docs/erd/automatic-purchase-erd.md
git commit -m "docs: add automatic purchase ERD"
```

---

### Task 4: Automatic Purchase API Specification

**Files:**
- Create: `docs/api/automatic-purchase-api.md`
- Read: `docs/superpowers/specs/2026-08-25-getit-design.md`
- Read: `docs/integrations/ssafy-card-payment-contract.md`
- Read: `docs/requirements/automatic-purchase-requirements.md`
- Read: `docs/erd/automatic-purchase-erd.md`

**Interfaces:**
- Consumes: Canonical IDs, enums, fields, and transitions from Tasks 1–3.
- Produces: HTTP contracts referenced by Task 5 sequences.

- [ ] **Step 0: Create the artifact directory**

```bash
mkdir -p docs/api
```

- [ ] **Step 1: Define common API conventions**

Copy the Frozen Contracts authentication, authorization, timestamps, KRW, cursor pagination, integer `version`, HTTP mappings, and `Idempotency-Key` rules verbatim. Add a table mapping every internal state to user/admin-visible state, visible fields, allowed next action, and actor. Use this error shape:

```json
{
  "code": "PAYMENT_METHOD_INVALID",
  "message": "자동결제 카드를 다시 확인해 주세요.",
  "fieldErrors": []
}
```

- [ ] **Step 2: Specify payment-method endpoints**

Document request, response, validation, errors, and side effects for:

```text
POST   /api/payment-methods/automatic
GET    /api/payment-methods
PATCH  /api/payment-methods/{paymentMethodId}
DELETE /api/payment-methods/{paymentMethodId}
POST   /api/linked-accounts
POST   /api/linked-accounts/{linkedAccountId}/verify
```

The delete contract must describe termination of linked ACTIVE agents and deferred revocation for PAYMENT_PENDING agents.

The internal response exposes only `id`, `issuerCode`, `maskedNumber`, `alias`, and `status`. Persistence may additionally contain `subscriptionId` and `revocationRequestedAt`; neither is user-facing. The provider request/response comes only from Task 1's verified contract. DELETE immediately ends linked ACTIVE agents, persists `revocationRequestedAt` when PAYMENT_PENDING users exist, and completes provider revocation after those payments resolve.

Linked-account verification responses expose only masked account data and verification state. They never expose authentication codes, institution credentials, or raw provider payloads.

Every provider-changing payment-method and linked-account endpoint requires scoped `Idempotency-Key`, commits its `financial_operation` marker before the call, and defines lost-response lookup/idempotency recovery. Once marked, the mutation is never sent again. If Task 1's PASS contract does not provide such recovery, these endpoint contracts must not be designed and execution has already stopped.

- [ ] **Step 3: Specify agent endpoints**

Document full JSON schemas and examples for:

```text
POST   /api/automatic-purchases
GET    /api/automatic-purchases
GET    /api/automatic-purchases/{agentId}
PATCH  /api/automatic-purchases/{agentId}
POST   /api/automatic-purchases/{agentId}/extend
DELETE /api/automatic-purchases/{agentId}
POST   /api/automatic-purchases/{agentId}/recreate
```

Use the explicit integer `version` field for concurrent edits. PATCH, extend, and delete reject PAYMENT_PENDING and every terminal state with HTTP 409. Recreate is a distinct creation command and is allowed only when the source agent is `PAYMENT_FAILED`, `PAYMENT_METHOD_INVALID`, `CANCELLED`, or `EXPIRED`.

Use only the integer `version` mechanism: every PATCH, extend, and delete request includes `version`; mismatch returns `409 VERSION_CONFLICT`. Define the complete request fields:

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

Recreate verifies an ACTIVE owned payment method and creates a new agent ID, version 0, and new created_at. A non-recreatable source state returns `409 AGENT_NOT_RECREATABLE`; ordinary mutation of PAYMENT_PENDING or a terminal state returns `409 AGENT_NOT_MUTABLE`.

- [ ] **Step 4: Specify order, payment, and administrator endpoints**

Document:

```text
POST /api/listings/{listingId}/purchase
POST /api/price-offers/{priceOfferId}/purchase
GET  /api/orders/{orderId}
GET  /api/payments/{paymentId}
GET  /api/admin/payments/review-required
POST /api/admin/payments/{paymentId}/reconcile
POST /api/orders/{orderId}/ticket-sent
POST /api/orders/{orderId}/confirm
POST /api/orders/{orderId}/cancel
POST /api/orders/{orderId}/disputes
POST /api/admin/disputes/{disputeId}/resolve
POST /api/admin/settlements/{settlementId}/reconcile
POST /api/admin/refunds/{refundId}/reconcile
```

Responses must expose user-safe payment states without leaking institution keys or raw financial responses. Define exact preconditions and resulting order/settlement/refund states for every POST. Financial reconciliation mutations require `Idempotency-Key`; ordinary order state commands require `version`.

For every endpoint, include HTTP method/path, actor role, ownership predicate, request schema, response schema, state/version precondition, idempotency behavior, side effects, and complete error set. Both manual listing purchase and accepted-price-offer purchase require scoped `Idempotency-Key`, exactly-once external authorization, and participate in the same listing-row-lock race; listing-triggered automatic matching owns the lock first when concurrent. Linked-account creation and verification establish the verified settlement and refund destinations (seller accounts for settlement, buyer accounts for refund). Settlement/refund create commands and every reconciliation command require both the owning resource `version` and `Idempotency-Key`.

For every external-call endpoint and internal recovery trigger, map the parent domain resource to `financial_operation.owner_type`, `operation_type`, parent/child relationship, allowed transition, and the requirement and sequence that demonstrate it.

The dispute API validates the frozen adjacency rules, records evidence and resolution, increments the confirmed violation sequence, applies 7-day/30-day/permanent seller suspension, and changes all seller AVAILABLE listings to `SUSPENDED_BY_POLICY`. It does not cancel ongoing orders or already-reserved price offers and applies no fine, deposit, wallet debit, extra monetary deduction, or direct trust-score reduction. After temporary suspension expiry, reactivation uses the existing seller-owned listing mutation contract outside this automatic-purchase endpoint set and is always manual. No sequence may infer adjacency from consecutive numbers alone.

- [ ] **Step 5: Add endpoint-to-requirement traceability**

For every endpoint, list the `AP-*` requirements it implements. Confirm every user-triggered requirement from Task 2 maps to an endpoint and every scheduler-only requirement is labeled internal. Add an explicit internal-trigger table for Dutch tick, AVAILABLE recovery, agent expiry, payment history polling, automatic order confirmation, settlement/refund recovery, and post-commit notifications.

- [ ] **Step 6: Validate and commit the API specification**

Run:

```bash
set -euo pipefail
rg -n "^### (GET|POST|PATCH|DELETE) /api/" docs/api/automatic-purchase-api.md
rg '^### (GET|POST|PATCH|DELETE) /api/' docs/api/automatic-purchase-api.md | awk 'END { exit NR == 26 ? 0 : 1 }'
while IFS= read -r endpoint; do
  rg -F "### $endpoint" docs/api/automatic-purchase-api.md | awk 'END { exit NR == 1 ? 0 : 1 }'
done <<'ENDPOINTS'
POST /api/payment-methods/automatic
GET /api/payment-methods
PATCH /api/payment-methods/{paymentMethodId}
DELETE /api/payment-methods/{paymentMethodId}
POST /api/linked-accounts
POST /api/linked-accounts/{linkedAccountId}/verify
POST /api/automatic-purchases
GET /api/automatic-purchases
GET /api/automatic-purchases/{agentId}
PATCH /api/automatic-purchases/{agentId}
POST /api/automatic-purchases/{agentId}/extend
DELETE /api/automatic-purchases/{agentId}
POST /api/automatic-purchases/{agentId}/recreate
POST /api/listings/{listingId}/purchase
POST /api/price-offers/{priceOfferId}/purchase
GET /api/orders/{orderId}
GET /api/payments/{paymentId}
GET /api/admin/payments/review-required
POST /api/admin/payments/{paymentId}/reconcile
POST /api/orders/{orderId}/ticket-sent
POST /api/orders/{orderId}/confirm
POST /api/orders/{orderId}/cancel
POST /api/orders/{orderId}/disputes
POST /api/admin/disputes/{disputeId}/resolve
POST /api/admin/settlements/{settlementId}/reconcile
POST /api/admin/refunds/{refundId}/reconcile
ENDPOINTS
if rg -n "TB[D]|TO[D]O|wallet|locked_amount" docs/api/automatic-purchase-api.md; then exit 1; fi
```

Expected: all listed endpoints are present; the placeholder/obsolete-term scan is empty.

```bash
git add docs/api/automatic-purchase-api.md
git commit -m "docs: add automatic purchase API specification"
```

---

### Task 5: Automatic Purchase Sequence Diagrams

**Files:**
- Create: `docs/sequences/automatic-purchase-sequences.md`
- Read: `docs/superpowers/specs/2026-08-25-getit-design.md`
- Read: `docs/integrations/ssafy-card-payment-contract.md`
- Read: `docs/requirements/automatic-purchase-requirements.md`
- Read: `docs/erd/automatic-purchase-erd.md`
- Read: `docs/api/automatic-purchase-api.md`

**Interfaces:**
- Consumes: Approved states, database operations, and HTTP endpoints from Tasks 1–4.
- Produces: Executable interaction narratives for implementation and testing.

- [ ] **Step 0: Create the artifact directory**

```bash
mkdir -p docs/sequences
```

- [ ] **Step 1: Add registration and matching-trigger diagrams**

Create named Mermaid diagrams `SEQ-01 등록과 기존 매물 탐색`, `SEQ-02 신규 매물 즉시 매칭`, and `SEQ-03 더치 틱과 AVAILABLE 복구 스캔`. Registration returns after the immediate existing-listing scan finishes; if it triggers payment, the response contains the resolved agent state or PAYMENT_PENDING when provider reconciliation is required. Show PaymentMethod ownership/status validation and matching order. SEQ-01 also shows payment-method registration's durable financial-operation marker and lookup-only lost-response recovery.

- [ ] **Step 2: Add success, decline, and ambiguous-result diagrams**

Create `SEQ-04 카드 자동결제 성공`, `SEQ-05 명확한 카드 거절과 다음 후보`, `SEQ-06 UNKNOWN 조회 후 성공`, and `SEQ-07 REVIEW_REQUIRED 관리자 조정`. Show ListingMatchingService, MySQL, PaymentOrchestrator, SSAFY Financial API, OrderService, NotificationService, and SMS Provider. Mark every transaction boundary, external call outside the transaction, exact state owner, and call count.

- [ ] **Step 3: Add compensation and concurrency diagrams**

Create `SEQ-08 승인 후 DB 확정 실패와 환불 이체 보상`, `SEQ-09 자동매칭·수동구매·두 서버가 한 매물 경쟁`, and `SEQ-10 두 매물이 한 에이전트 경쟁`. SEQ-09 must contain both a concurrent manual-purchase lane and two automatic matcher lanes, and show listing-triggered automatic matching acquiring the listing lock first. Show listing `FOR UPDATE`, conditional agent claim, unique constraints, retry after restart, and which contender loses without calling the financial API.

- [ ] **Step 4: Add lifecycle and notification diagrams**

Create `SEQ-11 만료와 PAYMENT_PENDING 경쟁`, `SEQ-12 자동결제 카드 해지`, and `SEQ-13 커밋 후 SMS 실패`. Show ACTIVE-only expiry, deferred payment-method revocation, the revocation financial-operation marker and lookup-only recovery, web-notification persistence, and SMS failure leaving payment/order unchanged.

- [ ] **Step 5: Add settlement and refund diagrams**

Create `SEQ-14 구매확정·자동확정과 판매자 정산` and `SEQ-15 판매자 취소·분쟁 승소와 계좌 환불`. Include linked-account verification, settlement/refund `REQUESTED`, durable request-start marker, external call, lookup-only restart recovery, `UNKNOWN`, `REVIEW_REQUIRED`, successful terminal state, and original-transaction correlation while each provider request uses a fresh institution transaction ID. SEQ-15 has two explicit branches: seller cancellation ends the order as `CANCELLED`, while buyer dispute victory ends it as `REFUNDED`; its dispute branch also shows false-adjacency evidence, violation sequencing, seller suspension, listing policy suspension, preservation of ongoing orders/reserved offers, absence of monetary/trust-score deductions, and manual reactivation after a temporary suspension.

Every diagram must use this exact structure so validation can associate one heading, one block, and one identity comment:

````markdown
### SEQ-01 등록과 기존 매물 탐색
```mermaid
sequenceDiagram
%% SEQ-01 등록과 기존 매물 탐색
```
````

- [ ] **Step 6: Validate and commit the sequences**

Run:

```bash
set -euo pipefail
rg '^```mermaid$' docs/sequences/automatic-purchase-sequences.md | awk 'END { exit NR == 15 ? 0 : 1 }'
rg '^sequenceDiagram$' docs/sequences/automatic-purchase-sequences.md | awk 'END { exit NR == 15 ? 0 : 1 }'
seq -w 1 15 | while read -r id; do
  rg "^### SEQ-$id " docs/sequences/automatic-purchase-sequences.md | awk 'END { exit NR == 1 ? 0 : 1 }'
  rg "^%% SEQ-$id " docs/sequences/automatic-purchase-sequences.md | awk 'END { exit NR == 1 ? 0 : 1 }'
done
awk '
  /^### SEQ-[0-9][0-9] / { expected=$2; getline; if ($0 != "```mermaid") exit 1; getline; if ($0 != "sequenceDiagram") exit 1; getline; if ($2 != expected) exit 1; seen[expected]++ }
  END { if (length(seen) != 15) exit 1; for (id in seen) if (seen[id] != 1) exit 1 }
' docs/sequences/automatic-purchase-sequences.md
rg -n "PAYMENT_PENDING|UNKNOWN|REVIEW_REQUIRED|PAYMENT_FAILED" docs/sequences/automatic-purchase-sequences.md
if rg -n "TB[D]|TO[D]O|wallet|locked_amount" docs/sequences/automatic-purchase-sequences.md; then exit 1; fi
```

Expected: exactly 15 named Mermaid diagrams; all critical states are present; placeholder/obsolete-term scan is empty. Render every Mermaid block with the repository-supported Mermaid CLI if available; if no renderer exists, record that limitation in the task report and verify fence balance plus Mermaid headers mechanically.

```bash
git add docs/sequences/automatic-purchase-sequences.md
git commit -m "docs: add automatic purchase sequences"
```

---

### Task 6: Cross-Artifact Consistency Review

**Files:**
- Modify: `docs/requirements/automatic-purchase-requirements.md`
- Modify: `docs/erd/automatic-purchase-erd.md`
- Modify: `docs/api/automatic-purchase-api.md`
- Modify: `docs/sequences/automatic-purchase-sequences.md`

**Interfaces:**
- Consumes: All artifacts from Tasks 1–5.
- Produces: A reviewed artifact set ready to drive backend implementation planning.

- [ ] **Step 1: Build the traceability matrix**

Append a matrix to the requirements document with these columns:

```markdown
| Requirement | ERD entity/constraint | API or internal trigger | Sequence | Acceptance test |
|---|---|---|---|---|
```

Include every `AP-*` requirement exactly once as the primary row. Prefix the first cell as `TRACE-AP-*` (for example `TRACE-AP-PAY-001`) so trace rows are mechanically distinguishable from the frozen manifest and acceptance rows.

Every row involving an external financial call must name both its domain entity and `financial_operation`, and point to the sequence that shows the PREPARED/STARTED/recovery lifecycle.

- [ ] **Step 2: Compare owner-qualified state vocabularies**

Create this exact matrix in the traceability appendix and verify every owner/state pair against ERD transitions, API exposure mapping, and relevant sequences:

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

Internal-only states need an API mapping but need not appear as raw values in user response examples. `FAILED` must be checked as an owner-qualified token so it is not confused with `PAYMENT_FAILED`.

- [ ] **Step 3: Scan for contradictions and placeholders**

Run:

```bash
set -euo pipefail
awk -F'|' '
  $2 ~ /^ AP-(REG|MATCH|PAY|REC|NOTIFY|ORDER|TEST)-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ | $/,"",id); manifest[id]++ }
  $2 ~ /^ AC-AP-(REG|MATCH|PAY|REC|NOTIFY|ORDER|TEST)-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ AC-| $/,"",id); acceptance[id]++ }
  $2 ~ /^ TRACE-AP-(REG|MATCH|PAY|REC|NOTIFY|ORDER|TEST)-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ TRACE-| $/,"",id); trace[id]++ }
  END { for (id in manifest) { count++; if (manifest[id] != 1 || acceptance[id] != 1 || trace[id] != 1) exit 1 } for (id in acceptance) if (!(id in manifest)) exit 1; for (id in trace) if (!(id in manifest)) exit 1; exit count == 45 ? 0 : 1 }
' docs/requirements/automatic-purchase-requirements.md
for id in AP-REG-001 AP-REG-002 AP-REG-003 AP-REG-004 AP-REG-005 AP-REG-006 AP-REG-007 AP-REG-008 AP-MATCH-001 AP-MATCH-002 AP-MATCH-003 AP-MATCH-004 AP-MATCH-005 AP-MATCH-006 AP-MATCH-007 AP-MATCH-008 AP-MATCH-009 AP-PAY-001 AP-PAY-002 AP-PAY-003 AP-PAY-004 AP-PAY-005 AP-PAY-006 AP-PAY-007 AP-PAY-008 AP-PAY-009 AP-PAY-010 AP-REC-001 AP-REC-002 AP-REC-003 AP-NOTIFY-001 AP-NOTIFY-002 AP-NOTIFY-003 AP-ORDER-001 AP-ORDER-002 AP-ORDER-003 AP-ORDER-004 AP-ORDER-005 AP-ORDER-006 AP-ORDER-007 AP-ORDER-008 AP-TEST-001 AP-TEST-002 AP-TEST-003 AP-TEST-004; do
  rg -F "| $id |" docs/requirements/automatic-purchase-requirements.md | awk 'END { exit NR == 1 ? 0 : 1 }'
  rg -F "| AC-$id |" docs/requirements/automatic-purchase-requirements.md | awk 'END { exit NR == 1 ? 0 : 1 }'
  rg -F "| TRACE-$id |" docs/requirements/automatic-purchase-requirements.md | awk 'END { exit NR == 1 ? 0 : 1 }'
done
if rg -n "TB[D]|TO[D]O|TB[A]|FIXM[E]|미정|추후 결정|wallet|wallet_tx|locked_amount|PROCESSING" docs/requirements docs/erd docs/api docs/sequences; then exit 1; fi
```

Expected: no output.

- [ ] **Step 4: Verify Markdown and Mermaid fences**

Run:

```bash
set -euo pipefail
for file in docs/requirements/automatic-purchase-requirements.md docs/erd/automatic-purchase-erd.md docs/api/automatic-purchase-api.md docs/sequences/automatic-purchase-sequences.md; do
  rg '^```' "$file" | awk 'END { exit NR % 2 }' || exit 1
done
```

Expected: exit code 0.

- [ ] **Step 5: Review the final diff and commit corrections**

```bash
git diff --check
git diff -- docs/requirements/automatic-purchase-requirements.md docs/erd/automatic-purchase-erd.md docs/api/automatic-purchase-api.md docs/sequences/automatic-purchase-sequences.md
git add docs/requirements/automatic-purchase-requirements.md docs/erd/automatic-purchase-erd.md docs/api/automatic-purchase-api.md docs/sequences/automatic-purchase-sequences.md
git commit -m "docs: align automatic purchase design artifacts"
```
