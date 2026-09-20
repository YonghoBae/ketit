# 등록된 카드로 바로 결제 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 수동구매와 제안가 결제에서 이미 등록해 둔 카드로 바로 결제할 수 있게 하고, 카드가 없는 회원을 위해 결제위젯 경로를 그대로 남긴다.

**Architecture:** 두 진입점(매물 구매·제안 결제)이 이미 `PurchaseService.confirmAndBuild` 하나로 모이고 거기서 `CardPaymentGateway.confirm`을 부른다. 그 한 곳에 분기를 넣어, 요청이 결제수단을 지목하면 `CardPaymentGateway.approve`를 부른다. **`approve`는 이미 있고 자동구매가 쓰고 있다** — 게이트웨이도 토스 호출도 새로 만들지 않는다. 승인 이후의 `payment`·`order` 흐름은 세 경로가 이미 공유한다(`ESCROW-FLOW-001`).

**Tech Stack:** Java 21 · Spring Boot 4.1.1 · Spring Data JPA · MySQL 8.4 · JUnit 5 · MockMvc · Testcontainers · React · vitest

**Jira:** S15P21B105-122

**Branch:** `feature/S15P21B105-122-saved-card-checkout`, `develop`에서 딴다.

## Global Constraints

- **두 경로를 모두 남긴다.** 위젯을 없애면 카드를 등록하지 않은 회원이 아무것도 살 수 없다.
- **카드 금액이 0보다 클 때 `paymentKey`와 `paymentMethodId`는 정확히 하나만 온다.** 둘 다 오거나 둘 다 없으면 422다. 포인트로 전액을 내면 둘 다 없는 것이 정상이며 제공자 호출 자체가 없다.
- **결제수단은 호출자 소유여야 하고 `ACTIVE`여야 한다.** 남의 것은 403(존재를 숨기는 404로 바꾸지 않는다), 해지된 것은 409.
- **승인 이후 흐름에 경로별 분기를 만들지 않는다**(`ESCROW-FLOW-001`). 갈리는 것은 제공자 호출 한 줄뿐이다.
- **외부 호출은 트랜잭션 밖에서 정확히 1회다.** 지금 `confirmAndBuild`가 지키는 규약을 그대로 지킨다 — 마커를 먼저 커밋하고, 호출하고, 결과를 반영한다.
- 예외 분류를 바꾸지 않는다. `UnsupportedOperationException`은 그대로 다시 던지고, 그 밖의 `RuntimeException`은 "실패"가 아니라 "모른다"다.
- HTTP 오류 규약: 스키마에 없는 필드 400, 값 부적합 422, 타인 리소스 403, 없는 기능 404, 상태 충돌 409.
- 커밋은 Conventional Commits, 한국어 본문, 제목 끝에 마침표 없음, Jira 키 없음.
- 백엔드 테스트는 배포 서버에서 돈다(`backend/CLAUDE.md` 명령어 절). **기준선은 실행해서 재고 그 값을 쓴다 — 넘겨받은 숫자를 믿지 않는다.**

---

## 파일 구조

### 고치는 파일

| 경로 | 무엇을 |
|---|---|
| `backend/src/main/java/com/getit/purchase/dto/PurchaseListingRequest.java` | `paymentMethodId` 추가 |
| `backend/src/main/java/com/getit/purchase/dto/PurchaseOfferRequest.java` | 같음 |
| `backend/src/main/java/com/getit/purchase/PurchaseService.java` | `confirmAndBuild`에 경로 분기 |
| `backend/src/main/java/com/getit/purchase/PurchaseErrors.java` | 결제수단 관련 오류 |
| `backend/src/main/java/com/getit/contract/CardPaymentGateway.java` | `confirm` javadoc 정정 |
| `backend/src/test/java/com/getit/purchase/` | 두 경로 테스트 |
| `docs/requirements/automatic-purchase-requirements.md` | `AP-PAY-010` 본문·`AC-` 행·TRACE 행 |
| `docs/requirements/escrow-order-requirements.md` | §4 도입부 |
| `docs/requirements/listing-requirements.md` | 150행 괄호 설명 |
| `docs/api/` | 두 결제 엔드포인트의 요청·오류 |
| `docs/integrations/toss-payments-contract.md` | 용도 구분 |
| `backend/CLAUDE.md` | 테스트 기준선 |
| `frontend/src/pages/ApiCheckoutPage.tsx` | 결제수단 선택 |
| `frontend/src/api/` | 요청에 `paymentMethodId` |

새로 만드는 파일은 프론트엔드 테스트 하나뿐일 수 있다. 백엔드는 기존 파일만 고친다.

---

## Task 1: 등록 카드 결제 경로

**Files:**
- Modify: `backend/src/main/java/com/getit/purchase/dto/PurchaseListingRequest.java`, `PurchaseOfferRequest.java`, `PurchaseService.java`, `PurchaseErrors.java`, `backend/src/main/java/com/getit/contract/CardPaymentGateway.java`
- Test: `backend/src/test/java/com/getit/purchase/` 아래 기존 테스트

**Interfaces:**
- Consumes: `CardPaymentGateway.approve(String providerIdempotencyKey, String providerOrderId, String billingKey, int amount)`; `PaymentMethodRepository`; `PaymentMethod.getBillingKey()`·`getStatus()`·소유자; `PurchaseClaimService.Claim`
- Produces: 요청 필드 `paymentMethodId`; `PurchaseErrors`의 결제수단 오류들

- [ ] **Step 1: 기존 결제 경로를 먼저 읽는다**

`PurchaseService.confirmAndBuild`와 그 호출부 둘, 그리고 `PaymentOrchestrator.authorize`(자동구매가 `approve`를 부르는 곳)를 읽는다. **자동구매가 `approve`를 어떻게 부르는지가 이 태스크의 본보기다** — 인자 순서, 멱등키 채번, 예외 분류를 그대로 따른다. 다르게 하면 같은 제공자 호출이 두 가지 모양으로 갈린다.

`PaymentMethodRepository`에 소유자와 상태로 거르는 조회가 이미 있는지 확인하고, 있으면 그것을 쓴다. 없으면 만든다.

- [ ] **Step 2: 실패하는 테스트를 쓴다**

수동구매 API 테스트에 아래를 더한다. 기존 테스트 클래스의 회원·매물·결제수단 준비 방식을 그대로 따른다.

1. 등록된 `ACTIVE` 카드를 지목하면 결제가 성공하고, 게이트웨이의 `approve`가 그 카드의 `billingKey`와 청구액으로 **정확히 1회** 불린다. `confirm`은 불리지 않는다.
2. `paymentKey`로 결제하면 지금처럼 `confirm`이 불리고 `approve`는 불리지 않는다.
3. 카드 금액이 0보다 큰데 둘 다 없으면 422이고 제공자 호출 0회.
4. 둘 다 오면 422이고 제공자 호출 0회.
5. 남의 결제수단 id를 지목하면 403이고 제공자 호출 0회, 결제 기록도 남지 않는다.
6. 해지된(`REVOKED`) 결제수단을 지목하면 409이고 제공자 호출 0회.
7. 포인트로 전액을 내면 둘 다 없어도 성공하고 제공자 호출이 0회다(기존 동작 — 회귀 방지).
8. 제안가 결제에서도 1번과 같다.

**제공자 호출 횟수를 세는 단언이 이 태스크의 핵심이다.** 상태 코드만 보면 분기가 잘못돼도 통과한다.

- [ ] **Step 3: 실패를 확인한다**

Run: 배포 서버에서 `./gradlew test --tests 'com.getit.purchase.*'`
Expected: 컴파일 실패 — `paymentMethodId`가 없다.

- [ ] **Step 4: 요청 DTO를 고친다**

두 record에 `Long paymentMethodId`를 더한다. Bean Validation으로 "둘 중 하나"를 표현하지 않는다 — 카드 금액이 0인지에 따라 규칙이 달라지므로 서비스가 판정한다. 두 필드의 javadoc에 **정확히 하나만 온다는 것과 포인트 전액일 때는 둘 다 없다는 것**을 적는다.

- [ ] **Step 5: 오류를 더한다**

`PurchaseErrors`에 추가한다. 코드 문자열은 `docs/api/`의 기존 결제 오류와 같은 어휘를 쓴다.

- 결제수단과 결제 키가 동시에 왔거나 둘 다 없다 → 422
- 타인 소유 결제수단 → 403
- 해지된 결제수단 → 409
- 없는 결제수단 → 404

각 메서드의 javadoc에 **왜 그 상태코드인지**를 적는다. 특히 타인 소유가 404가 아니라 403인 이유(존재를 숨기지 않는다, `escrow-order-requirements.md` §1.2)를 남긴다.

- [ ] **Step 6: 서비스에 분기를 넣는다**

`confirmAndBuild`가 `paymentKey` 하나를 받던 것을, 어느 경로인지를 담은 값을 받도록 바꾼다. 포인트 전액 조기 반환과 멱등키 채번은 **분기보다 앞에** 그대로 둔다 — 둘 다 경로와 무관하다.

제공자 호출 한 줄만 갈린다.

```java
approval = usesSavedCard
        ? cardPaymentGateway.approve(providerIdempotencyKey, claim.providerOrderId(), billingKey, claim.chargeAmount())
        : cardPaymentGateway.confirm(providerIdempotencyKey, paymentKey, claim.providerOrderId(), claim.chargeAmount());
```

결제수단 조회와 검증(소유·상태)은 **제공자 호출 전에, 그리고 멱등키 마커를 커밋하기 전에** 끝낸다. 검증 실패로 마커만 남으면 대사 큐에 유령 건이 쌓인다.

`try`/`catch`의 예외 분류는 손대지 않는다.

- [ ] **Step 7: `CardPaymentGateway`의 javadoc을 고친다**

`confirm`의 설명이 "수동구매·가격제안 결제가 쓴다"고 단정한다. 이제 그 둘은 경로를 고를 수 있으므로, `confirm`은 위젯 경로가, `approve`는 등록 카드 경로와 자동구매가 쓴다고 적는다. `approve` 쪽에도 자동구매 전용이 아니라는 것을 남긴다.

- [ ] **Step 8: 통과를 확인한다**

Run: `./gradlew test --tests 'com.getit.purchase.*'` 그리고 전체 `./gradlew test`
Expected: 전부 통과. 전체 개수를 재서 기록한다.

- [ ] **Step 9: 커밋한다**

```bash
git add backend/src/main/java/com/getit/purchase backend/src/main/java/com/getit/contract backend/src/test/java/com/getit/purchase
git commit -m "feat(purchase): 등록된 카드로 바로 결제한다

수동구매와 제안가 결제가 결제수단을 지목하면 빌링 승인으로, 결제 키를
보내면 지금처럼 결제 승인으로 간다. 갈리는 것은 제공자 호출 한 줄이고
승인 이후 흐름은 세 경로가 그대로 공유한다(ESCROW-FLOW-001).

approve는 새로 만든 것이 아니라 자동구매가 쓰던 것을 그대로 쓴다.

결제수단 검증은 멱등키 마커를 커밋하기 전에 끝낸다. 검증 실패로 마커만
남으면 대사 큐에 아무도 처리할 수 없는 건이 쌓인다."
```

---

## Task 2: 규범 문서

`AP-PAY-010`이 경로 구분의 정본이고 세 문서가 그것을 인용한다. 정본부터 고치고 인용처를 따라간다.

**Files:**
- Modify: `docs/requirements/automatic-purchase-requirements.md`, `docs/requirements/escrow-order-requirements.md`, `docs/requirements/listing-requirements.md`, `docs/api/`(수동구매·제안가 결제 엔드포인트), `docs/integrations/toss-payments-contract.md`, `backend/CLAUDE.md`

**Interfaces:**
- Consumes: Task 1이 확정한 실제 동작. **코드를 읽고 문서를 쓴다**
- Produces: 없음

- [ ] **Step 1: `AP-PAY-010`을 고친다**

지금 문장은 "수동·가격제안은 그때그때 프론트엔드 결제위젯이 발급한 결제 키를 확정한다"이다. 두 경로를 모두 서술하도록 고치되 **경로가 둘이 된 이유**를 남긴다 — 등록해 둔 카드를 매번 다시 입력하게 하는 것이 불필요하고, 승인 이후 흐름이 동일해 분기 비용이 제공자 호출 한 줄이기 때문이다.

같은 문단에 **빌링키의 용도**를 적는다. 빌링키는 정기결제용으로 발급받는 값이며, 일회성 구매에 쓰는 것은 테스트 환경에서 동작하지만 실서비스라면 심사 시 용도를 그렇게 신고해야 한다. 이 판단을 적어 두지 않으면 나중에 반드시 다시 논의된다.

`AC-AP-PAY-010` 행(357행 부근)과 `TRACE-AP-PAY-010` 행(431행 부근)도 두 경로를 담도록 고친다. 지금 AC 행은 "수동·가격제안은 결제 승인(confirm)"이라고 못 박고 있다.

- [ ] **Step 2: 인용처를 따라간다**

```bash
grep -rn 'AP-PAY-010\|결제위젯\|위젯이 발급' docs/ backend/src/ frontend/src/
```

`escrow-order-requirements.md` §4 도입부(92행 부근)와 `listing-requirements.md` 150행의 괄호 설명("결제는 그때그때 토스 위젯으로 한다")이 확실히 걸린다. 나머지 hit도 각각 판단한다 — 여전히 참인 문장은 두고, 거짓이 된 것만 고친다.

- [ ] **Step 3: API 명세를 고친다**

수동구매와 제안가 결제 엔드포인트에 `paymentMethodId`를 추가하고, 요청 필드 표에 **"카드 금액이 0보다 클 때 `paymentKey`와 정확히 하나"**를 적는다. 오류표에 Task 1이 실제로 내는 코드와 상태를 더한다 — 코드에서 확인하고 적는다.

엔드포인트 개수는 늘지 않으니 헤더 숫자는 그대로다. 그래도 `grep -c`로 확인한다.

- [ ] **Step 4: 제공자 계약을 고친다**

`docs/integrations/toss-payments-contract.md`가 "서버는 카드 원문·CVC를 절대 받지 않는다"와 일회성 결제의 위젯 처리를 적고 있다. 그 진술은 **여전히 참이다** — 등록 카드 경로도 카드 원문을 받지 않고 빌링키만 쓴다. 바꿀 것은 "일회성 결제 = 위젯"이라는 함의뿐이며, 빌링 승인이 일회성에도 쓰인다는 사실과 그 용도 주의를 더한다.

- [ ] **Step 5: 검증한다**

```bash
cd /home/ssafy/workspace/getit
for f in docs/requirements/*.md; do
  awk -F'|' -v F="$f" '
    $2 ~ /^ [A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ | $/,"",id); m[id]++ }
    $2 ~ /^ AC-[A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ AC-| $/,"",id); a[id]++ }
    END { d=0; for(i in m) if(!(i in a)) d++; for(i in a) if(!(i in m)) d++;
          printf "%-52s %d/%d mismatch=%d\n", F, length(m), length(a), d }' "$f"
done
grep -hoE '^### (GET|POST|PATCH|PUT|DELETE) /api/[^ ]*' docs/api/*.md | sort | uniq -d
grep -rnE 'TB[D]|TO[D]O|미정|추후 결정' docs/ | grep -v 'docs/superpowers/plans/'
```

Expected: 전부 `mismatch=0`, 중복 없음, 금지어 없음. `docs/README.md`의 총계는 ID 개수가 안 늘면 그대로다 — 늘렸다면 표 행과 헤더를 함께 맞춘다.

- [ ] **Step 6: 커밋한다**

```bash
git add docs/ backend/CLAUDE.md
git commit -m "docs(purchase): 수동구매·제안가 결제의 두 결제 경로를 규범에 반영한다

AP-PAY-010이 수동·가격제안을 결제 승인 하나로 못 박고 있었다. 등록해 둔
카드를 매번 다시 입력하게 할 이유가 없고, 승인 이후 흐름이 동일해 분기
비용이 제공자 호출 한 줄뿐이라 두 경로를 모두 둔다.

빌링키가 정기결제용 값이라는 것과, 일회성 구매에 쓰는 판단의 근거를 함께
적었다. 적어 두지 않으면 나중에 같은 논의를 처음부터 다시 한다."
```

---

## Task 3: 체크아웃 화면

**Files:**
- Modify: `frontend/src/pages/ApiCheckoutPage.tsx`, `frontend/src/api/`(구매 요청 타입과 호출), `frontend/src/pages/ApiCheckoutPage.test.tsx`(없으면 만든다)

**Interfaces:**
- Consumes: Task 1의 요청 필드 `paymentMethodId`; 기존 결제수단 목록 조회 API
- Produces: 없음

- [ ] **Step 1: 지금 화면을 읽는다**

`ApiCheckoutPage`가 위젯을 붙이는 방식(`mountTossWidget`, `clientKey`, `cardAmount` 의존성)과 결제 버튼의 활성 조건을 먼저 읽는다. **위젯 마운트는 카드 금액이 0보다 크고 클라이언트 키가 있을 때만 일어난다** — 등록 카드를 고른 상태에서는 마운트할 이유가 없다.

`PaymentMethodsPage`가 결제수단 목록을 어떻게 불러오는지 확인하고 같은 클라이언트를 쓴다.

- [ ] **Step 2: 결제수단 선택을 넣는다**

카드 금액이 0보다 클 때만 보인다.

- 등록된 `ACTIVE` 카드 목록을 라디오로 보여주고 **첫 번째를 기본 선택**한다.
- 마지막 항목은 "다른 카드로 결제"다. 그걸 고르면 위젯을 마운트한다.
- 등록된 카드가 없으면 선택 UI 없이 지금처럼 위젯만 보인다.
- 목록 조회가 실패해도 결제를 막지 않는다 — 위젯 경로로 떨어뜨리고 안내만 남긴다.

결제 버튼은 **고른 경로에 따라** 다르게 동작한다. 등록 카드면 서버를 바로 부르고, 위젯이면 지금처럼 `widget.requestPayment`로 결제창을 연다. 버튼 비활성 조건도 그에 맞춘다 — 지금은 위젯이 준비되지 않으면 비활성인데, 등록 카드 경로에서는 위젯이 없어도 눌려야 한다.

공용 컴포넌트를 먼저 찾는다(`frontend/CLAUDE.md`). 라디오 목록에 쓸 것이 이미 있으면 그것을 쓴다.

- [ ] **Step 3: 테스트를 쓴다**

1. 등록 카드가 있으면 목록이 보이고 첫 항목이 선택돼 있다.
2. 그 상태로 결제하면 요청 본문에 `paymentMethodId`가 실리고 `paymentKey`는 없다.
3. "다른 카드로 결제"를 고르면 위젯이 마운트되고, 결제 시 `paymentKey` 경로로 간다.
4. 등록 카드가 없으면 선택 UI가 없고 위젯만 보인다.
5. 목록 조회가 실패해도 위젯으로 결제할 수 있다.
6. 카드 금액이 0이면(포인트 전액) 선택 UI도 위젯도 없다.

- [ ] **Step 4: 검사를 돌린다**

```bash
cd frontend && npm run lint && npm run test && npm run build
```

- [ ] **Step 5: 커밋한다**

```bash
git add frontend/
git commit -m "feat(frontend): 체크아웃에서 등록된 카드를 고를 수 있게 한다

등록된 카드가 있으면 라디오로 보여주고 첫 항목을 기본 선택한다. 다른
카드로 결제하려면 지금처럼 위젯이 뜬다. 등록된 카드가 없거나 목록 조회가
실패하면 위젯 경로로 떨어진다 — 결제를 막지 않는다.

위젯은 그 경로를 고를 때만 마운트한다. 등록 카드로 결제하는 사람에게
결제창을 준비시킬 이유가 없다."
```

---

## 실행 후 (사람이 판단한다)

- **검증은 S15P21B105-121이 병합·배포된 뒤에 가능하다.** 지금 개발 서버는 빌링키 발급이 400이라 등록된 카드가 한 장도 없고, 등록 카드 경로를 시험할 대상이 없다.
- MR 제목 `feat(purchase): 등록된 카드로 바로 결제 [S15P21B105-122]`. 자동 CI가 없으므로 실행한 명령과 결과를 본문에 적는다.
