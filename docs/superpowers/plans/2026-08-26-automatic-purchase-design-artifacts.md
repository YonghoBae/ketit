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
- A card failure ends the agent as `PAYMENT_FAILED`; an ambiguous result holds the listing and becomes `REVIEW_REQUIRED` after two minutes.
- Seller settlement goes to a verified linked account; refunds cancel the original card transaction.
- Platform fee is 0%, shipping is a fixed 3,000 KRW only when `SHIPPING` is selected.
- Preserve all unrelated workspace changes and commit only the artifact files named by each task.

---

### Task 1: Automatic Purchase Functional Requirements

**Files:**
- Create: `docs/requirements/automatic-purchase-requirements.md`
- Read: `docs/superpowers/specs/2026-08-25-getit-design.md`

**Interfaces:**
- Consumes: Design sections 2, 3, 7, 9, 10, 11, 14, and 15.
- Produces: Requirement IDs `AP-REG-*`, `AP-MATCH-*`, `AP-PAY-*`, `AP-REC-*`, `AP-NOTIFY-*`, and `AP-TEST-*` referenced by Tasks 2–5.

- [ ] **Step 1: Create the document skeleton and scope**

```markdown
# 자동구매 기능 요구사항 정의서

## 1. 목적과 범위
조건 등록부터 카드 자동결제 결과 확정, 실패 복구, 알림까지를 정의한다.

## 2. 액터
- 구매자
- 판매자
- 관리자
- 매칭 스케줄러
- 결제 복구 스케줄러
- SSAFY 교육용 금융망

## 3. 상태 정의
## 4. 등록·수정·종료 요구사항
## 5. 매칭 요구사항
## 6. 카드 결제·복구 요구사항
## 7. 알림 요구사항
## 8. 정산·환불 연계 요구사항
## 9. 비기능 요구사항
## 10. 인수 조건
```

- [ ] **Step 2: Write registration and lifecycle requirements**

Add atomic requirements including these exact rules:

```markdown
- **AP-REG-001** 구매자는 ACTIVE 상태의 자동결제 카드, 공연, 장당 최대가격, 매수를 지정해야 한다.
- **AP-REG-002** 등록 시 카드 한도나 결제 가능 금액을 조회하지 않는다.
- **AP-REG-003** 만료시각은 빠른 선택 또는 직접 입력하며 현재부터 최대 24시간이다.
- **AP-REG-004** ACTIVE 상태의 수정·연장은 created_at을 현재 시각으로 갱신한다.
- **AP-REG-005** PAYMENT_PENDING 상태부터 수정·취소·연장을 거부한다.
- **AP-REG-006** 만료·취소·결제실패 에이전트는 자동 재등록하지 않으며 조건 불러오기만 제공한다.
- **AP-REG-007** 결제수단 해지 시 연결된 ACTIVE 에이전트를 PAYMENT_METHOD_INVALID로 종료한다.
```

- [ ] **Step 3: Write matching and payment requirements**

Document SQL-filtered candidate selection, detailed matching, seller-attested adjacency, delivery-method intersection, conditional agent claim, listing claim, payment snapshot, and all success/failure/unknown transitions. Include:

```markdown
- **AP-PAY-001** 선점 트랜잭션은 listing과 agent를 PAYMENT_PENDING으로 바꾸고 payment REQUESTED를 저장한다.
- **AP-PAY-002** 카드 승인 API는 선점 트랜잭션 커밋 후 한 번만 호출한다.
- **AP-PAY-003** 명확한 실패는 agent를 PAYMENT_FAILED, listing을 AVAILABLE로 바꾸고 다음 후보 매칭을 시작한다.
- **AP-PAY-004** 불명확 응답은 UNKNOWN으로 기록하고 5·15·30·60·120초에 결과를 조회한다.
- **AP-PAY-005** 120초 후에도 불명확하면 REVIEW_REQUIRED로 전환하고 listing을 보류한다.
```

- [ ] **Step 4: Add acceptance criteria tables**

For every requirement, add Given/When/Then criteria. Cover at least concurrent buyers, concurrent listings selecting one agent, Dutch price snapshots, card failure, response loss after approval, card revocation, expiration racing with payment, SMS failure, and recovery after server restart.

- [ ] **Step 5: Validate requirement completeness**

Run:

```bash
rg -n "AP-(REG|MATCH|PAY|REC|NOTIFY|TEST)-[0-9]{3}" docs/requirements/automatic-purchase-requirements.md
rg -n "TB[D]|TO[D]O|미정|추후 결정" docs/requirements/automatic-purchase-requirements.md
```

Expected: requirement IDs are present; the placeholder scan returns no output.

- [ ] **Step 6: Commit the functional requirements**

```bash
git add docs/requirements/automatic-purchase-requirements.md
git commit -m "docs: add automatic purchase requirements"
```

---

### Task 2: Automatic Purchase ERD

**Files:**
- Create: `docs/erd/automatic-purchase-erd.md`
- Read: `docs/requirements/automatic-purchase-requirements.md`

**Interfaces:**
- Consumes: Requirement IDs and state names from Task 1.
- Produces: Canonical entity and column names used by Tasks 3 and 4.

- [ ] **Step 1: Define the entity catalog**

Create a table describing responsibility and ownership for `user`, `linked_account`, `payment_method`, `performance_session`, `listing`, `listing_dutch`, `agent`, `payment`, `order`, `settlement`, `refund`, and `notification`.

- [ ] **Step 2: Write the Mermaid ER diagram**

Use this relationship backbone and fill every entity with concrete columns, types, PKs, FKs, and status enums from the spec:

```mermaid
erDiagram
  USER ||--o{ PAYMENT_METHOD : registers
  USER ||--o{ LINKED_ACCOUNT : verifies
  USER ||--o{ AGENT : creates
  PERFORMANCE_SESSION ||--o{ LISTING : contains
  LISTING ||--o| LISTING_DUTCH : configures
  LISTING ||--o{ PAYMENT : attempts
  AGENT ||--o{ PAYMENT : initiates
  PAYMENT ||--o| ORDER : creates
  ORDER ||--o| SETTLEMENT : settles
  ORDER ||--o{ REFUND : refunds
  USER ||--o{ NOTIFICATION : receives
```

- [ ] **Step 3: Define constraints and indexes**

Document these exact constraints:

```sql
UNIQUE payment(institution_tx_id)
UNIQUE order(payment_id)
UNIQUE order(listing_id)
UNIQUE order(agent_id) WHERE agent_id IS NOT NULL
INDEX agent(status, created_at, id)
INDEX listing(status, created_at, id)
INDEX payment(status, updated_at)
INDEX agent(performance_id, status, expires_at)
```

Where MySQL cannot express a partial unique index, specify the nullable unique-column/JPA enforcement strategy explicitly.

- [ ] **Step 4: Add state transition tables**

List allowed transitions for listing, agent, payment, order, settlement, refund, and payment_method. Include the actor/service allowed to perform each transition and the invariant checked before it.

- [ ] **Step 5: Validate ERD vocabulary**

Run:

```bash
rg -n "PAYMENT_PENDING|PAYMENT_FAILED|PAYMENT_METHOD_INVALID|REVIEW_REQUIRED" docs/erd/automatic-purchase-erd.md
rg -n "wallet|locked_amount|TB[D]|TO[D]O" docs/erd/automatic-purchase-erd.md
```

Expected: all current states are present; obsolete wallet terms and placeholders are absent.

- [ ] **Step 6: Commit the ERD**

```bash
git add docs/erd/automatic-purchase-erd.md
git commit -m "docs: add automatic purchase ERD"
```

---

### Task 3: Automatic Purchase API Specification

**Files:**
- Create: `docs/api/automatic-purchase-api.md`
- Read: `docs/requirements/automatic-purchase-requirements.md`
- Read: `docs/erd/automatic-purchase-erd.md`

**Interfaces:**
- Consumes: Canonical IDs, enums, and transitions from Tasks 1–2.
- Produces: HTTP contracts referenced by Task 4 sequences.

- [ ] **Step 1: Define common API conventions**

Specify authentication, ISO-8601 Asia/Seoul timestamps, integer KRW amounts, pagination, error envelope, and idempotency behavior. Use this error shape:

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
```

The delete contract must describe termination of linked ACTIVE agents and deferred revocation for PAYMENT_PENDING agents.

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

Include `If-Match` or an explicit version field for concurrent edits, and reject mutation from PAYMENT_PENDING onward with HTTP 409.

- [ ] **Step 4: Specify order, payment, and administrator endpoints**

Document:

```text
GET  /api/orders/{orderId}
GET  /api/payments/{paymentId}
GET  /api/admin/payments/review-required
POST /api/admin/payments/{paymentId}/reconcile
```

Responses must expose user-safe payment states without leaking institution keys or raw financial responses.

- [ ] **Step 5: Add endpoint-to-requirement traceability**

For every endpoint, list the `AP-*` requirements it implements. Confirm every user-triggered requirement from Task 1 maps to an endpoint and every scheduler-only requirement is labeled internal.

- [ ] **Step 6: Validate and commit the API specification**

Run:

```bash
rg -n "^### (GET|POST|PATCH|DELETE) /api/" docs/api/automatic-purchase-api.md
rg -n "TB[D]|TO[D]O|wallet|locked_amount" docs/api/automatic-purchase-api.md
```

Expected: all listed endpoints are present; the placeholder/obsolete-term scan is empty.

```bash
git add docs/api/automatic-purchase-api.md
git commit -m "docs: add automatic purchase API specification"
```

---

### Task 4: Automatic Purchase Sequence Diagrams

**Files:**
- Create: `docs/sequences/automatic-purchase-sequences.md`
- Read: `docs/requirements/automatic-purchase-requirements.md`
- Read: `docs/erd/automatic-purchase-erd.md`
- Read: `docs/api/automatic-purchase-api.md`

**Interfaces:**
- Consumes: Approved states, database operations, and HTTP endpoints from Tasks 1–3.
- Produces: Executable interaction narratives for implementation and testing.

- [ ] **Step 1: Add the automatic purchase registration sequence**

Show React, API, AgentService, PaymentMethodRepository, MySQL, and MatchingService. Include card ownership/status validation, agent insert, immediate existing-listing scan, and the response returning the final state if matching finishes synchronously.

- [ ] **Step 2: Add successful matching and payment sequence**

Show ListingMatchingService, MySQL, PaymentOrchestrator, SSAFY Financial API, OrderService, NotificationService, and SMS Provider. Mark transaction boundaries explicitly and show SMS only after the success transaction commits.

- [ ] **Step 3: Add failure and ambiguous-result sequences**

Create separate Mermaid diagrams for:

```text
card decline → PAYMENT_FAILED → listing release → next candidate
HTTP timeout → UNKNOWN → scheduled history checks → success
120 seconds unresolved → REVIEW_REQUIRED → administrator reconcile
approval success → DB finalization failure → recovery → card cancellation compensation
```

- [ ] **Step 4: Add concurrency sequences**

Show two app servers competing for one listing and two listings competing for one agent. Identify the listing `FOR UPDATE`, conditional agent status update, and unique-order constraints that select the winner.

- [ ] **Step 5: Add settlement and refund sequences**

Show purchase confirmation creating `settlement REQUESTED` before account transfer, and seller cancellation/dispute victory creating `refund REQUESTED` before card cancellation. Include UNKNOWN and REVIEW_REQUIRED branches.

- [ ] **Step 6: Validate and commit the sequences**

Run:

```bash
rg -c '^```mermaid' docs/sequences/automatic-purchase-sequences.md
rg -n "PAYMENT_PENDING|UNKNOWN|REVIEW_REQUIRED|PAYMENT_FAILED" docs/sequences/automatic-purchase-sequences.md
rg -n "TB[D]|TO[D]O|wallet|locked_amount" docs/sequences/automatic-purchase-sequences.md
```

Expected: at least eight Mermaid diagrams; all critical states are present; placeholder/obsolete-term scan is empty.

```bash
git add docs/sequences/automatic-purchase-sequences.md
git commit -m "docs: add automatic purchase sequences"
```

---

### Task 5: Cross-Artifact Consistency Review

**Files:**
- Modify: `docs/requirements/automatic-purchase-requirements.md`
- Modify: `docs/erd/automatic-purchase-erd.md`
- Modify: `docs/api/automatic-purchase-api.md`
- Modify: `docs/sequences/automatic-purchase-sequences.md`

**Interfaces:**
- Consumes: All artifacts from Tasks 1–4.
- Produces: A reviewed artifact set ready to drive backend implementation planning.

- [ ] **Step 1: Build the traceability matrix**

Append a matrix to the requirements document with these columns:

```markdown
| Requirement | ERD entity/constraint | API or internal trigger | Sequence | Acceptance test |
|---|---|---|---|---|
```

Include every `AP-*` requirement exactly once as the primary row.

- [ ] **Step 2: Compare state vocabularies mechanically**

Run:

```bash
for state in ACTIVE PAYMENT_PENDING DONE PAYMENT_FAILED PAYMENT_METHOD_INVALID CANCELLED EXPIRED REQUESTED UNKNOWN SUCCEEDED FAILED REVIEW_REQUIRED; do
  rg -l "$state" docs/requirements/automatic-purchase-requirements.md docs/erd/automatic-purchase-erd.md docs/api/automatic-purchase-api.md docs/sequences/automatic-purchase-sequences.md
done
```

Expected: each state appears in every artifact where its owning entity is described; inspect and correct missing or conflicting transitions.

- [ ] **Step 3: Scan for contradictions and placeholders**

Run:

```bash
rg -n "TB[D]|TO[D]O|미정|추후 결정|wallet|wallet_tx|locked_amount|PROCESSING" docs/requirements docs/erd docs/api docs/sequences
```

Expected: no output.

- [ ] **Step 4: Verify Markdown and Mermaid fences**

Run:

```bash
for file in docs/requirements/automatic-purchase-requirements.md docs/erd/automatic-purchase-erd.md docs/api/automatic-purchase-api.md docs/sequences/automatic-purchase-sequences.md; do
  count=$(rg -c '^```' "$file")
  test $((count % 2)) -eq 0 || exit 1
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
