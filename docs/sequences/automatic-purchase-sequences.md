# 자동구매 시퀀스 다이어그램

> 파생 원본: `docs/superpowers/specs/2026-08-25-getit-design.md` (§2·§9·§11·§14)
> 상위 산출물: `docs/requirements/automatic-purchase-requirements.md`(45개 AP-*), `docs/erd/getit-erd.md`(§5 상태 전이표), `docs/api/automatic-purchase-api.md`(§4.3·§6.4), `docs/integrations/ssafy-card-payment-contract.md`(VERDICT: PASS)
> 작성일: 2026-08-26 · 이 문서는 자동구매 상호작용의 정본이며 **정확히 15개**의 다이어그램(SEQ-01 ~ SEQ-15)으로 구성된다. API 명세 §6.4의 "시퀀스" 열은 이 목록을 참조하는 조언적 값이고, 다이어그램의 범위와 내용은 이 문서가 정한다.

## 목차

- [0. 표기 규약](#0-표기-규약)
- [1. 등록과 매칭 트리거](#1-등록과-매칭-트리거)
- [2. 카드 승인 결과의 세 갈래](#2-카드-승인-결과의-세-갈래)
- [3. 보상과 동시성](#3-보상과-동시성)
- [4. 결제수단 종료와 알림](#4-결제수단-종료와-알림)
- [5. 정산과 환불](#5-정산과-환불)
- [6. 요구사항 추적](#6-요구사항-추적)

## 0. 표기 규약

### 0.1 참가자 별칭

| 별칭 | 실체 | 역할 |
|---|---|---|
| `API` | GETIT API 계층 | 인증·검증·멱등·`version` 처리 |
| `LM` | `ListingMatchingService` | 매칭 트리거 실행, 매물 행 잠금, 조건부 에이전트 선점 |
| `DB` | MySQL | 모든 상태의 유일한 원본 |
| `PO` | `PaymentOrchestrator` | `financial_operation` 마커, 카드 승인, 결과 확정, 대사 |
| `FIN` | SSAFY 교육용 금융망 | 외부 제공자 |
| `OS` | `OrderService` | `order`·`settlement`·`refund` 전이 |
| `NS` | `NotificationService` | 웹 알림 저장과 커밋 이후 SMS 발송 |
| `SMS` | SMS Provider | 보조 알림 채널 |

### 0.2 트랜잭션과 외부 호출의 표기

- **파란 `rect`** = 하나의 DB 트랜잭션 경계다. 블록의 시작이 트랜잭션 시작, `commit` 메시지가 커밋이다.
- **주황 `rect`** = 외부 금융망 호출 구간이며 **항상 DB 트랜잭션 밖**이다. 파란 블록 안에 외부 호출이 들어간 다이어그램은 이 문서에 없다.
- 모든 상태 전이 메시지는 **그 상태의 소유자**(ERD §5의 "주체" 열)가 발신한다. `Note`로 소유자와 외부 호출 횟수를 명시한다.
- 기관거래고유번호(`institution_tx_id`)는 **요청마다 새로 채번하는 20자리 난수**다. 다이어그램에서 "새 기관거래고유번호"라고 적힌 곳은 모두 새 채번이다.
- 조회 전용 호출(`inquireSubscriptionHistory`, `inquireSubscriptionList`, `inquireTransactionHistoryList`)은 제공자를 변경하지 않으므로 반복해도 결제·이체를 만들지 않는다.

### 0.3 다이어그램 목록

| ID | 제목 | 주 요구사항 |
|---|---|---|
| SEQ-01 | 등록과 기존 매물 탐색 | AP-REG-001·002·003·008, AP-MATCH-003 |
| SEQ-02 | 신규 매물 즉시 매칭 | AP-MATCH-001·002·004~008, AP-PAY-001 |
| SEQ-03 | 더치 틱과 AVAILABLE 복구 스캔 | AP-MATCH-001·003·009 |
| SEQ-04 | 카드 자동결제 성공 | AP-PAY-002·003·010, AP-NOTIFY-001 |
| SEQ-05 | 명확한 카드 거절과 다음 후보 | AP-PAY-004, AP-NOTIFY-003 |
| SEQ-06 | UNKNOWN 조회 후 성공 | AP-PAY-005·006 |
| SEQ-07 | REVIEW_REQUIRED 관리자 조정 | AP-PAY-007, AP-REC-001 |
| SEQ-08 | 승인 후 DB 확정 실패와 환불 이체 보상 | AP-PAY-008, AP-ORDER-007 |
| SEQ-09 | 자동매칭·수동구매·두 서버가 한 매물 경쟁 | AP-MATCH-008, AP-PAY-009·010 |
| SEQ-10 | 두 매물이 한 에이전트 경쟁 | AP-MATCH-008, AP-TEST-001 |
| SEQ-11 | 만료와 PAYMENT_PENDING 경쟁 | AP-REC-003, AP-REG-005 |
| SEQ-12 | 자동결제 카드 해지 | AP-REG-008, AP-REG-005 |
| SEQ-13 | 커밋 후 SMS 실패 | AP-NOTIFY-001·002·003 |
| SEQ-14 | 구매확정·자동확정과 판매자 정산 | AP-ORDER-002·003·004·008 |
| SEQ-15 | 판매자 취소·분쟁 승소와 계좌 환불 | AP-ORDER-005·006·007·008 |

---

## 1. 등록과 매칭 트리거

> SEQ-01은 자동결제 카드 등록의 durable 마커와 조회 전용 유실 복구를 선행 단계로 보이고, 이어서 에이전트 등록이 즉시 기존 매물을 탐색한 뒤 응답한다는 사실을 보인다. 요구사항: AP-REG-001, AP-REG-002, AP-REG-003, AP-REG-008, AP-MATCH-001, AP-MATCH-003, AP-MATCH-004, AP-MATCH-005, AP-PAY-001.

### SEQ-01 등록과 기존 매물 탐색
```mermaid
sequenceDiagram
%% SEQ-01 등록과 기존 매물 탐색
    autonumber
    actor Buyer as 구매자
    participant API as GETIT API
    participant PM as PaymentMethodService
    participant DB as MySQL
    participant FIN as SSAFY Financial API
    participant LM as ListingMatchingService
    participant PO as PaymentOrchestrator

    Note over Buyer,FIN: 선행 단계 — 자동결제 카드 등록. AP-REG-008
    Buyer->>API: POST /api/payment-methods/automatic + Idempotency-Key
    API->>PM: 등록 위임. cardNo 는 저장하지 않는다
    rect rgb(226, 240, 255)
        Note over PM,DB: TX1 소유 도메인 행 커밋. 상태 소유자 = 결제수단 등록 서비스
        PM->>DB: INSERT payment_method status=ACTIVE, subscription_id=NULL, 고유 subscription_service_name
        DB-->>PM: commit
    end
    rect rgb(226, 240, 255)
        Note over PM,DB: TX2 durable 마커. financial_operation 소유자 = 금융망 연동 서비스
        PM->>DB: INSERT financial_operation owner=PAYMENT_METHOD type=SUBSCRIPTION_REGISTER parent=NULL status=PREPARED, provider_request_id UUID, 새 기관거래고유번호
        PM->>DB: UPDATE financial_operation SET request_started_at=now, status=STARTED
        DB-->>PM: commit
    end
    rect rgb(226, 240, 255)
        Note over PM,DB: TX2-a 서비스 생성 자식 작업 마커. 부모는 방금 커밋한 PREPARED SUBSCRIPTION_REGISTER 다
        PM->>DB: INSERT financial_operation SUBSCRIPTION_REGISTER parent=등록 작업, 자기 행에 새 기관거래고유번호, status=PREPARED
        PM->>DB: UPDATE status=STARTED, request_started_at=now
        DB-->>PM: commit
    end
    rect rgb(255, 244, 229)
        Note over PM,FIN: 외부 호출 구간 — DB 트랜잭션 밖. 1단계 서비스 생성 1회
        PM->>FIN: createSubscriptionService 고유 serviceName, monthlyPrice=1, category, planName
        alt 명확한 성공
            FIN-->>PM: REC.serviceId
        else 응답 유실
            FIN--xPM: 타임아웃. 재호출 0회. inquireSubscriptionService 목록에 고유 serviceName 이 있는지로 도달 여부와 serviceId 를 함께 확정한다
        end
        Note over PM,FIN: 복구는 조회 전용이다. 목록에 없으면 미도달이므로 새 PREPARED 작업으로 1단계를 다시 수행한다
    end
    rect rgb(226, 240, 255)
        Note over PM,DB: TX2-b serviceId 저장과 원 등록 작업 PREPARED → STARTED. 이 커밋 직후에만 구독 등록을 발행한다
        PM->>DB: payment_method.subscription_service_id 저장, 서비스 생성 자식 작업 SUCCEEDED
        PM->>DB: UPDATE financial_operation SUBSCRIPTION_REGISTER SET request_started_at=now, status=STARTED
        DB-->>PM: commit
    end
    rect rgb(255, 244, 229)
        Note over PM,FIN: 외부 호출 구간 — DB 트랜잭션 밖. 2단계 등록 mutation 1회
        PM->>FIN: subscriptionPayment serviceId, cardNo, billingCycle=MONTHLY, endDate 미지정
        alt 명확한 성공
            FIN-->>PM: REC.subscriptionId, 마스킹 cardNo
        else 응답 유실
            FIN--xPM: 타임아웃. 원 요청 도달 여부 불명
        end
    end
    opt 응답 유실 — 조회 전용 복구
        rect rgb(226, 240, 255)
            Note over PM,DB: 자식 조회 작업 마커 트랜잭션. 외부 호출보다 먼저 커밋한다
            PM->>DB: INSERT financial_operation HISTORY_LOOKUP parent=등록 작업, 새 기관거래고유번호, status=PREPARED
            PM->>DB: UPDATE status=STARTED, request_started_at=now
            DB-->>PM: commit
        end
        rect rgb(255, 244, 229)
            Note over PM,FIN: 외부 호출 구간 — DB 트랜잭션 밖. 조회 전용 1회
            PM->>FIN: inquireSubscriptionList 고유 serviceName
            FIN-->>PM: 고유 subscriptionName 매칭으로 subscriptionId 복구
            Note over PM,FIN: subscriptionPayment 재호출 0회. 판별 불가면 작업 UNKNOWN 유지 후 503 PROVIDER_RESULT_UNKNOWN
        end
    end
    rect rgb(226, 240, 255)
        Note over PM,DB: TX3 결과 확정
        PM->>DB: UPDATE payment_method subscription_id·masked_number, financial_operation SUCCEEDED
        DB-->>PM: commit
    end
    Note over PM,DB: 같은 카드를 다시 등록하면 새 serviceName 의 서비스와 구독이 하나 더 생긴다. GETIT 은 카드번호를 저장하지 않으므로 동일 카드 중복을 탐지하지 않으며 탐지할 필요도 없다
    API-->>Buyer: 201 Created status=ACTIVE

    Note over Buyer,PO: 본 흐름 — 에이전트 등록과 기존 매물 즉시 탐색
    Buyer->>API: POST /api/automatic-purchases + Idempotency-Key
    API->>DB: SELECT payment_method WHERE user_id=본인 AND status=ACTIVE AND subscription_id IS NOT NULL AND revocation_requested_at IS NULL
    DB-->>API: 소유·상태 검증 통과
    Note right of API: AP-REG-001 필수 5종 검증. AP-REG-002 카드 한도 조회 0회. AP-REG-003 expires_at 은 now+24h 이내이며 마지막 회차 시작시각 이전
    rect rgb(226, 240, 255)
        Note over API,DB: 에이전트 생성 트랜잭션. 상태 소유자 = 구매자 API. 외부 호출 0회
        API->>DB: INSERT agent status=ACTIVE, version=0, created_at=now
        DB-->>API: commit
    end
    API->>LM: afterCommit 에이전트 활성화 트리거. AP-MATCH-001
    LM->>DB: SQL 프리필터 — 같은 공연, 선택 회차, 정확히 일치하는 매수, max_unit_price 이상 조건, agent ACTIVE, listing AVAILABLE
    DB-->>LM: 후보 매물을 listing.created_at, listing.id 순으로 반환. AP-MATCH-003
    loop 후보 매물마다 건별 트랜잭션
        rect rgb(226, 240, 255)
            Note over LM,DB: 선점 트랜잭션. 매물 행 잠금이 조건부 에이전트 선점보다 앞선다
            LM->>DB: SELECT listing FOR UPDATE
            alt listing 이 AVAILABLE 이 아님
                LM->>LM: 첫 줄에서 종료. 매물별 매칭 함수는 멱등
            else AVAILABLE
                LM->>DB: 이 매물에서 에이전트 우선순위 재적용 — agent.created_at, agent.id
                LM->>LM: 상세 매칭 — 좌석유형·좌석등급, 층, 앞번호 상한, 판매자 표기 연석, 거래방식 교집합, 판매자 평점
                LM->>DB: UPDATE agent SET status=PAYMENT_PENDING WHERE id=:agentId AND status=ACTIVE
                alt 영향 행 0
                    LM->>LM: 이미 다른 매물에 선점됨. 후보 건너뜀
                else 영향 행 1
                    LM->>DB: listing AVAILABLE → PAYMENT_PENDING, payment REQUESTED 생성, 단가·매수·거래방식·배송비·총액 스냅샷
                    DB-->>LM: commit
                end
            end
        end
    end
    opt 선점이 성립한 경우
        LM->>PO: 카드 승인 위임. 상세 흐름은 SEQ-04
        PO-->>LM: 확정 결과 또는 대사 대기
    end
    LM-->>API: 즉시 탐색 종료
    API-->>Buyer: 201 Created. 미체결이면 ACTIVE, 확정되었으면 DONE 또는 PAYMENT_FAILED, 제공자 대사가 필요하면 PAYMENT_PENDING
```

확정 사항

- 트랜잭션 경계는 여섯 개다. 결제수단 행, 등록 마커(`PREPARED`), 서비스 생성 자식 마커, `serviceId` 저장과 원 작업 `STARTED`, 결제수단 결과, 에이전트 생성이 각각 독립 트랜잭션이며 선점은 매물마다 별도 트랜잭션이다. 유실 복구 경로에서는 자식 조회 작업 마커 트랜잭션이 **조회 호출보다 먼저** 커밋된다.
- 등록은 **두 호출의 복합 작업**이다. 1단계 `createSubscriptionService`는 `SUBSCRIPTION_REGISTER` 마커의 자식 작업으로 자기 기관거래고유번호를 갖고(SEQ-04의 사전 건수 조회 자식과 같은 패턴), `REC.serviceId`를 `payment_method.subscription_service_id`에 영속한다. 2단계 `subscriptionPayment`가 마커 자신의 호출이다.
- 외부 호출 횟수: 서비스 생성 1회, 정기결제 등록 mutation 1회, 유실 시 조회 전용 목록 조회 1회. 에이전트 등록 자체의 제공자 호출은 **0회**이고 `financial_operation`도 만들지 않는다.
- 상태 소유자: `payment_method`는 결제수단 등록 서비스, `agent`의 `(신규) → ACTIVE`는 구매자 API, `ACTIVE → PAYMENT_PENDING`과 `listing AVAILABLE → PAYMENT_PENDING`은 매칭 서비스, `payment (신규) → REQUESTED`도 매칭 서비스다.
- 등록 응답은 즉시 탐색이 끝난 뒤 반환한다. 체결이 일어났으면 해소된 에이전트 상태를 싣고, 제공자 대사가 필요한 경우에만 `PAYMENT_PENDING`을 싣는다.

> SEQ-02는 매물 등록·수정이 **자기 트랜잭션 안에서** 매물 행 잠금을 이미 보유한 채 매칭을 실행한다는 사실과 상세 매칭 규칙 전부를 보인다. 요구사항: AP-MATCH-001, AP-MATCH-002, AP-MATCH-004, AP-MATCH-005, AP-MATCH-006, AP-MATCH-007, AP-MATCH-008, AP-PAY-001.

### SEQ-02 신규 매물 즉시 매칭
```mermaid
sequenceDiagram
%% SEQ-02 신규 매물 즉시 매칭
    autonumber
    actor Seller as 판매자
    participant API as GETIT API
    participant LS as ListingService
    participant LM as ListingMatchingService
    participant DB as MySQL
    participant PO as PaymentOrchestrator

    Seller->>API: 매물 등록 또는 수정 요청
    API->>LS: 등록·수정 위임
    rect rgb(226, 240, 255)
        Note over LS,PO: 매물 등록·수정 트랜잭션. 이 트랜잭션이 매물 행 잠금을 보유한 채 매칭까지 실행한다. AP-MATCH-008
        LS->>DB: INSERT 또는 UPDATE listing status=AVAILABLE
        LS->>DB: SELECT listing FOR UPDATE
        DB-->>LS: 매물 행 잠금 획득
        LS->>LM: 매물 트리거 매칭 실행. 같은 트랜잭션·같은 잠금
        LM->>DB: SQL 프리필터 — 같은 공연, 선택 회차, 정확히 일치하는 매수, max_unit_price 이상, agent ACTIVE, listing AVAILABLE
        DB-->>LM: 후보 에이전트를 agent.created_at, agent.id 순으로 반환. AP-MATCH-002
        loop 후보 에이전트 우선순위 순
            LM->>LM: 상세 매칭 — 좌석유형·좌석등급, 층, 앞번호 상한, 연석, 거래방식 교집합, 판매자 평점
            Note right of LM: AP-MATCH-006 구매자 NULL 과 빈 배열은 제한 없음. 매칭에 필요한 판매자 값이 없으면 불일치
            Note right of LM: AP-MATCH-005 연석은 RESERVED 2매 이상에서 seller_attested_adjacent=true 만 후보. 좌석번호의 산술적 연속성은 요구하지 않는다
            Note right of LM: AP-MATCH-007 매수가 정확히 같지 않으면 후보에서 제외한다. 부분 구매는 없다
            alt 상세 매칭 불일치
                LM->>LM: 다음 후보로
            else 일치
                LM->>DB: UPDATE agent SET status=PAYMENT_PENDING WHERE id=:agentId AND status=ACTIVE
                alt 영향 행 0
                    LM->>LM: 다른 매물이 먼저 선점. 다음 후보로
                else 영향 행 1
                    LM->>LM: 거래방식 교집합에서 PIN → ONSITE → SHIPPING → OTHER 순서로 하나 확정. SHIPPING 이면 배송비 3000원 아니면 0원
                    LM->>DB: listing PAYMENT_PENDING, payment REQUESTED 생성, 단가·매수·거래방식·배송비·총액 스냅샷. AP-PAY-001
                end
            end
        end
        DB-->>LS: commit. 매물 행 잠금 해제
    end
    alt 선점 성립
        LM->>PO: afterCommit 카드 승인 위임. SEQ-04
        PO-->>LM: 결과 확정
    else 후보 전원 탈락
        LM->>LM: listing 은 AVAILABLE 유지. 다음 트리거나 복구 스캔에서 재시도
        Note over LM,DB: 밀린 후보 에이전트에게는 알림을 보내지 않는다
    end
    API-->>Seller: 매물 등록·수정 응답
```

확정 사항

- 트랜잭션 경계는 하나다. 매물 등록·수정과 매칭·선점이 같은 트랜잭션에서 같은 매물 행 잠금 아래 실행되므로 **이 경쟁에서 자동 매칭이 항상 먼저 잠금을 보유한다**(AP-MATCH-008).
- 외부 호출 횟수: 이 트랜잭션 안 **0회**. 카드 승인은 커밋 이후 SEQ-04에서 정확히 1회다.
- 상태 소유자: `listing (신규) → AVAILABLE`은 매물 등록 서비스, `listing AVAILABLE → PAYMENT_PENDING`과 `agent ACTIVE → PAYMENT_PENDING`, `payment (신규) → REQUESTED`는 매칭 서비스다.

> SEQ-03은 이벤트가 아니라 시간이 촉발하는 두 트리거, 즉 1분 더치 틱과 AVAILABLE 매물 복구 스캔이 겹쳐 실행돼도 중복 체결이 없음을 보인다. 요구사항: AP-MATCH-001, AP-MATCH-003, AP-MATCH-009, AP-REC-002.

### SEQ-03 더치 틱과 AVAILABLE 복구 스캔
```mermaid
sequenceDiagram
%% SEQ-03 더치 틱과 AVAILABLE 복구 스캔
    autonumber
    participant DT as DutchTickScheduler
    participant RS as AvailableRecoveryScanner
    participant LM as ListingMatchingService
    participant DB as MySQL
    participant PO as PaymentOrchestrator

    par 더치 틱 — 1분 고정 지연
        DT->>DB: 최근 70초 안에 하락 경계를 넘은 AVAILABLE 더치 매물 조회
        DB-->>DT: 대상 매물 0~2건
        loop 매물마다 건별 트랜잭션
            DT->>LM: onListingAvailable 매물 트리거 매칭
        end
    and AVAILABLE 복구 스캔 — 주기 실행
        RS->>DB: AVAILABLE 매물을 listing.created_at, listing.id 순으로 재검사. AP-MATCH-003
        DB-->>RS: 이벤트 유실·서버 중단 구간을 포함한 전체 목록
        loop 매물마다 건별 트랜잭션
            RS->>LM: onListingAvailable 매물 트리거 매칭
        end
    end

    rect rgb(226, 240, 255)
        Note over LM,DB: 매물 1건 선점 트랜잭션. 두 트리거가 같은 매물에 겹쳐 도착해도 같은 경로를 지난다
        LM->>DB: SELECT listing FOR UPDATE
        alt listing 이 AVAILABLE 이 아님
            LM->>LM: 첫 줄에서 종료. 멱등이므로 중복 주문이 생기지 않는다
        else AVAILABLE
            LM->>LM: 더치 단가 계산 — max 최저가와 시작가에서 하락폭 곱하기 경과 구간 수를 뺀 값. 체결 시각 계산. AP-MATCH-009
            Note right of LM: 계산값은 DB 에 갱신하지 않고 가격 이력 테이블도 두지 않는다
            LM->>DB: 후보 에이전트를 agent.created_at, agent.id 순으로 조회
            LM->>DB: UPDATE agent SET status=PAYMENT_PENDING WHERE id=:agentId AND status=ACTIVE
            alt 영향 행 1
                LM->>DB: listing PAYMENT_PENDING, payment REQUESTED, 계산된 단가를 payment.unit_price 로 스냅샷. order.price 는 결과 트랜잭션에서 이 값을 복사한다
                DB-->>LM: commit
            else 영향 행 0
                LM->>LM: 후보 건너뜀
            end
        end
    end
    opt 선점 성립
        LM->>PO: 카드 승인 위임. 스냅샷 총액으로 1회. SEQ-04
    end
    Note over DT,DB: 겹친 두 트리거 중 늦게 도착한 쪽은 매물 행 잠금 뒤 상태 확인에서 종료한다. ux_order_listing 이 마지막 방어선이다
    Note over RS,DB: 마지막 실행 시각과 이벤트 큐는 저장하지 않는다. 서버 중단 구간은 다음 스캔이 메꾼다. AP-REC-002
```

확정 사항

- 트랜잭션 경계: 매물 1건당 하나다. 스케줄러 조회는 트랜잭션 밖의 읽기다.
- 외부 호출 횟수: 스케줄링과 매칭 자체는 **0회**. 체결된 매물에 한해 카드 승인 1회.
- 상태 소유자: `listing`·`agent`·`payment`의 전이는 모두 매칭 서비스다. 더치 단가는 체결 시각의 계산값을 선점 트랜잭션에서 `payment.unit_price`에 스냅샷하고, 결과 트랜잭션에서 주문을 만들 때 그 값을 `order.price`로 복사한다. 이후의 추가 하락은 확정 금액을 바꾸지 않는다.

---

## 2. 카드 승인 결과의 세 갈래

> SEQ-04는 선점 커밋 이후의 durable 마커, 정확히 한 번의 승인 호출, 그리고 네 상태를 한 트랜잭션에 원자적으로 기록하는 확정 경로를 보인다. AP-PAY-002의 사전 이력 건수 스냅샷은 **정본 형태**로 그린다. 원 `CARD_AUTHORIZE` 작업을 먼저 `PREPARED`로 커밋하고, 그 작업을 부모로 하는 `HISTORY_LOOKUP` 자식 작업이 자기 기관거래고유번호를 영속한 뒤 사전 건수를 조회하며, 스냅샷을 저장하는 트랜잭션에서 원 작업을 `PREPARED → STARTED`로 넘긴 직후에만 승인을 발행한다. 요구사항: AP-PAY-001, AP-PAY-002, AP-PAY-003, AP-PAY-010, AP-NOTIFY-001, AP-ORDER-001.

### SEQ-04 카드 자동결제 성공
```mermaid
sequenceDiagram
%% SEQ-04 카드 자동결제 성공
    autonumber
    participant LM as ListingMatchingService
    participant DB as MySQL
    participant PO as PaymentOrchestrator
    participant FIN as SSAFY Financial API
    participant OS as OrderService
    participant NS as NotificationService
    participant SMS as SMS Provider

    rect rgb(226, 240, 255)
        Note over LM,DB: 선점 트랜잭션. SEQ-02 에서 커밋된 상태를 전제한다
        LM->>DB: listing PAYMENT_PENDING, agent PAYMENT_PENDING, payment REQUESTED, 금액 스냅샷 4종
        DB-->>LM: commit
    end
    LM->>PO: 승인 위임. payment_method.subscription_id 와 스냅샷 총액 전달

    PO->>DB: 같은 결제수단에 REQUESTED 또는 UNKNOWN 결제가 있는지 확인
    DB-->>PO: 없음. 같은 구독·결제일·금액 축의 승인을 직렬화하는 불변식 충족. AP-PAY-002
    Note over PO,DB: 선행 결제가 있어 승인을 미룬 건은 payment REQUESTED 이고 provider_request_started_at 은 NULL 로 남는다. 지연 승인 재개 스케줄러가 ix_payment_recovery 로 그 집합을 스캔해 선행 결제가 해소된 순간 이 지점부터 다시 진행한다. API 6.2
    rect rgb(226, 240, 255)
        Note over PO,DB: TX1 원 작업을 PREPARED 로 커밋한다. 상태 소유자 = 금융망 연동 서비스
        PO->>DB: INSERT financial_operation owner=PAYMENT type=CARD_AUTHORIZE parent=NULL status=PREPARED, provider_request_id UUID, 새 20자리 기관거래고유번호
        PO->>DB: payment 에 provider_request_id·institution_tx_id·provider_pay_date 기록
        DB-->>PO: commit
    end
    rect rgb(226, 240, 255)
        Note over PO,DB: TX2 사전 건수 조회를 위한 자식 작업 마커. 부모는 방금 커밋한 PREPARED CARD_AUTHORIZE 다
        PO->>DB: INSERT financial_operation HISTORY_LOOKUP parent=CARD_AUTHORIZE, 자기 행에 새 기관거래고유번호 영속, status=PREPARED
        PO->>DB: UPDATE status=STARTED, request_started_at=now
        DB-->>PO: commit
    end
    rect rgb(255, 244, 229)
        Note over PO,FIN: 외부 호출 구간 — DB 트랜잭션 밖. 조회 전용이며 제공자를 변경하지 않는다
        PO->>FIN: inquireSubscriptionHistory subscriptionId
        FIN-->>PO: 같은 구독·결제일·금액 축의 현재 건수
    end
    rect rgb(226, 240, 255)
        Note over PO,DB: TX3 사전 건수 스냅샷 저장과 원 작업 PREPARED → STARTED. 이 커밋 직후에만 승인을 발행한다
        PO->>DB: payment.history_count_snapshot 저장, 자식 조회 작업 SUCCEEDED
        PO->>DB: UPDATE financial_operation CARD_AUTHORIZE SET request_started_at=now, status=STARTED
        DB-->>PO: commit
    end
    rect rgb(255, 244, 229)
        Note over PO,FIN: 외부 호출 구간 — DB 트랜잭션 밖. 승인 mutation 정확히 1회
        PO->>FIN: paySubscriptionNow subscriptionId, amount=스냅샷 총액, payDate
        FIN-->>PO: REC.resultCode=H0000, paidAmount, paymentDate. 명확한 성공
    end
    rect rgb(226, 240, 255)
        Note over PO,NS: 결과 트랜잭션. 네 상태를 원자적으로 기록한다. AP-PAY-003
        PO->>DB: payment REQUESTED → SUCCEEDED
        PO->>OS: 주문 확정 요청
        OS->>DB: order 생성 status=PAID. ux_order_payment·ux_order_listing·ux_order_agent 통과
        PO->>DB: listing PAYMENT_PENDING → SOLD
        PO->>DB: agent PAYMENT_PENDING → DONE
        PO->>DB: financial_operation STARTED → SUCCEEDED
        PO->>NS: 체결 웹 알림 저장 요청
        NS->>DB: INSERT notification. 제공자 원문·카드번호·CVC·정기결제 식별자를 넣지 않는다
        DB-->>PO: commit
    end
    NS->>SMS: afterCommit SMS 발송 1회. 주문 상세 URL 포함. AP-NOTIFY-001
    SMS-->>NS: 발송 결과
    Note over PO,SMS: 카드 승인금은 구매확정 또는 자동확정 전까지 논리적 에스크로로 보유하며 판매자에게 정산하지 않는다. AP-ORDER-001
```

확정 사항

- 트랜잭션 경계는 다섯 개다. 선점, 원 작업 `PREPARED`, 자식 조회 작업 마커, 스냅샷 저장과 `STARTED`, 결과 확정. **외부 호출 두 건은 모두 트랜잭션 밖**이다.
- 외부 호출 횟수: 사전 이력 조회 1회(조회 전용 자식 작업), 승인 1회, SMS 1회. 재승인 0회.
- 상태 소유자: `payment REQUESTED → SUCCEEDED`, `listing PAYMENT_PENDING → SOLD`, `agent PAYMENT_PENDING → DONE`은 결제 결과 서비스, `order (신규) → PAID`는 `OrderService`, `financial_operation STARTED → SUCCEEDED`는 금융망 연동 서비스다.

> SEQ-05는 제공자의 명확한 거절이 에이전트를 종결시키고 매물을 즉시 재공개해 다음 후보로 넘어가는 경로를 보인다. 요구사항: AP-PAY-004, AP-MATCH-002, AP-NOTIFY-003, AP-REG-007.

### SEQ-05 명확한 카드 거절과 다음 후보
```mermaid
sequenceDiagram
%% SEQ-05 명확한 카드 거절과 다음 후보
    autonumber
    participant PO as PaymentOrchestrator
    participant DB as MySQL
    participant FIN as SSAFY Financial API
    participant LM as ListingMatchingService
    participant NS as NotificationService
    participant SMS as SMS Provider

    rect rgb(226, 240, 255)
        Note over PO,DB: durable 마커 트랜잭션. 에이전트 A 의 선점은 이미 커밋되어 있다
        PO->>DB: financial_operation CARD_AUTHORIZE PREPARED → STARTED, 새 기관거래고유번호
        DB-->>PO: commit
    end
    rect rgb(255, 244, 229)
        Note over PO,FIN: 외부 호출 구간 — DB 트랜잭션 밖. 승인 1회
        PO->>FIN: paySubscriptionNow subscriptionId, amount, payDate
        FIN-->>PO: E4046 가상카드 또는 카드 결제 한도 초과. 문서화된 업무 거절 코드이므로 명확한 거절. API 4.3 분류표
    end
    rect rgb(226, 240, 255)
        Note over PO,NS: 결과 트랜잭션. 세 상태를 원자적으로 기록한다. AP-PAY-004
        PO->>DB: payment REQUESTED → FAILED
        PO->>DB: listing PAYMENT_PENDING → AVAILABLE
        PO->>DB: agent A PAYMENT_PENDING → PAYMENT_FAILED
        PO->>DB: financial_operation STARTED → FAILED
        PO->>NS: 실패 알림 저장 요청
        NS->>DB: INSERT notification. 상태와 다음 행동만 담고 제공자 코드는 노출하지 않는다. AP-NOTIFY-003
        DB-->>PO: commit
    end
    NS->>SMS: afterCommit SMS 1회. 같은 조건 재등록 안내
    Note over PO,FIN: 다른 카드로 차례차례 승인하지 않는다. 재시도는 AP-REG-007 의 사용자 호출 재생성뿐이다

    PO->>LM: 커밋 이후 다음 후보 매칭 실행
    rect rgb(226, 240, 255)
        Note over LM,DB: 다음 후보 선점 트랜잭션
        LM->>DB: SELECT listing FOR UPDATE. 상태 AVAILABLE 확인
        LM->>DB: 후보 에이전트를 agent.created_at, agent.id 순으로 조회. AP-MATCH-002
        LM->>DB: UPDATE agent B SET status=PAYMENT_PENDING WHERE id=:B AND status=ACTIVE
        LM->>DB: listing PAYMENT_PENDING, payment REQUESTED 신규 1건
        DB-->>LM: commit
    end
    LM->>PO: 에이전트 B 승인 위임. 새 마커와 새 기관거래고유번호로 승인 1회
    Note over LM,SMS: 밀린 후보에게는 알림을 보내지 않는다. 실패한 에이전트 A 에게만 실패 알림 1건
```

확정 사항

- 트랜잭션 경계는 세 개다. 마커, 결과 확정, 다음 후보 선점.
- 외부 호출 횟수: 에이전트 A 승인 1회 실패, 같은 카드·다른 카드 재시도 0회, SMS 1회. 에이전트 B는 별도의 새 마커로 승인 1회.
- 상태 소유자: 세 전이 모두 결제 결과 서비스이며 `agent`는 `PAYMENT_FAILED`로 종결해 다시 나가는 전이가 없다.

> SEQ-06은 타임아웃이 실패가 아니라 `UNKNOWN`이라는 점, 그리고 조회 전용 이력 대사만으로 성공을 확정하는 자동구매 전용 경로를 보인다. 요구사항: AP-PAY-005, AP-PAY-006, AP-PAY-003, AP-PAY-010.

### SEQ-06 UNKNOWN 조회 후 성공
```mermaid
sequenceDiagram
%% SEQ-06 UNKNOWN 조회 후 성공
    autonumber
    participant PO as PaymentOrchestrator
    participant DB as MySQL
    participant FIN as SSAFY Financial API
    participant RC as ReconciliationScheduler
    participant OS as OrderService
    participant NS as NotificationService
    participant SMS as SMS Provider

    rect rgb(255, 244, 229)
        Note over PO,FIN: 외부 호출 구간 — DB 트랜잭션 밖. 승인 1회. 마커는 이미 STARTED
        PO->>FIN: paySubscriptionNow subscriptionId, amount, payDate
        FIN--xPO: 타임아웃. 응답 유실 또는 형식 오류
    end
    rect rgb(226, 240, 255)
        Note over PO,DB: 결과 트랜잭션. 실패가 아니라 미확정으로 기록한다. AP-PAY-005
        PO->>DB: payment REQUESTED → UNKNOWN, unknown_since=now
        PO->>DB: financial_operation STARTED → UNKNOWN
        Note right of DB: listing 과 agent 는 PAYMENT_PENDING 을 유지한다. 매물을 다시 판매하지 않는다
        DB-->>PO: commit
    end
    Note over PO,NS: 확정 전에는 알림을 보내지 않는다

    Note over RC,FIN: 자동구매 전용 대사. 수동·제안 결제는 카드 원문·CVC 부재로 서버 측 조회 수단이 없어 폴링 0회로 즉시 REVIEW_REQUIRED 다
    loop unknown_since 로부터 5·15·30·60·120초, 최대 5회
        rect rgb(226, 240, 255)
            Note over RC,DB: 자식 작업 마커 트랜잭션
            RC->>DB: INSERT financial_operation HISTORY_LOOKUP parent=CARD_AUTHORIZE, 새 기관거래고유번호, PREPARED → STARTED
            DB-->>RC: commit
        end
        rect rgb(255, 244, 229)
            Note over RC,FIN: 외부 호출 구간 — 조회 전용. 반복해도 결제를 만들지 않는다
            RC->>FIN: inquireSubscriptionHistory subscriptionId
            FIN-->>RC: REC.history 목록
        end
        alt 5초와 15초 시점 — 건수 변화 없음
            RC->>DB: 자식 작업 SUCCEEDED. 판별 보류. payment 는 UNKNOWN 유지
        else 30초 시점 — 같은 구독·결제일·금액 건수가 history_count_snapshot 보다 증가
            RC->>RC: 원 승인이 도달해 성공했음을 확정
            break 판별 완료 — 남은 60초와 120초 조회는 실행하지 않는다
                RC->>RC: 조회 루프 종료. 총 조회 3회
            end
        end
    end
    rect rgb(226, 240, 255)
        Note over RC,NS: 확정 트랜잭션. 결과는 AP-PAY-003 과 완전히 동일하다
        RC->>DB: payment UNKNOWN → SUCCEEDED
        RC->>OS: 주문 확정 요청
        OS->>DB: order 생성 status=PAID
        RC->>DB: listing PAYMENT_PENDING → SOLD
        RC->>DB: agent PAYMENT_PENDING → DONE
        RC->>DB: 원 CARD_AUTHORIZE 작업 UNKNOWN → SUCCEEDED
        RC->>NS: 체결 알림 저장
        NS->>DB: INSERT notification
        DB-->>RC: commit
    end
    NS->>SMS: afterCommit SMS 1회
```

확정 사항

- 트랜잭션 경계: 결과 기록, 조회마다의 자식 마커, 확정 트랜잭션. 조회 호출은 전부 트랜잭션 밖이다.
- 외부 호출 횟수: 승인 1회, 이력 조회 3회(5·15·30초 시점에서 확정), 승인 재전송 **0회**, SMS 1회. 판별이 늦으면 60·120초까지 최대 5회다.
- 상태 소유자: `payment REQUESTED → UNKNOWN`은 결제 결과 서비스, `UNKNOWN → SUCCEEDED`는 대사 스케줄러, `financial_operation`의 두 전이는 금융망 연동 서비스와 복구 서비스다.

> SEQ-07은 120초까지 판별하지 못한 결제만 `REVIEW_REQUIRED`가 되고 매물·에이전트는 `PAYMENT_PENDING`에 머물며, 관리자가 정상 성공·실패 전이로만 해소한다는 것을 보인다. 요구사항: AP-PAY-007, AP-REC-001, AP-NOTIFY-003, AP-PAY-004.

### SEQ-07 REVIEW_REQUIRED 관리자 조정
```mermaid
sequenceDiagram
%% SEQ-07 REVIEW_REQUIRED 관리자 조정
    autonumber
    participant RC as ReconciliationScheduler
    participant FIN as SSAFY Financial API
    participant DB as MySQL
    actor Admin as 관리자
    participant API as GETIT API
    participant OS as OrderService
    participant LM as ListingMatchingService
    participant NS as NotificationService
    participant SMS as SMS Provider

    loop 5·15·30·60·120초 다섯 시점
        rect rgb(255, 244, 229)
            Note over RC,FIN: 조회 전용. 매 호출마다 새 자식 HISTORY_LOOKUP 작업과 새 기관거래고유번호
            RC->>FIN: inquireSubscriptionHistory subscriptionId
            FIN-->>RC: 건수 변화 없음. 성공도 실패도 확정할 수 없음
        end
    end
    rect rgb(226, 240, 255)
        Note over RC,NS: 보류 트랜잭션. 상태가 바뀌는 것은 payment 하나뿐이다. AP-PAY-007
        RC->>DB: payment UNKNOWN → REVIEW_REQUIRED
        RC->>DB: 원 CARD_AUTHORIZE 작업 UNKNOWN → REVIEW_REQUIRED
        Note right of DB: listing 과 agent 는 PAYMENT_PENDING 유지. 새 기관거래고유번호로도 재승인하지 않는다
        RC->>NS: 확인 대기 알림 저장. 관리자 확인 중이라는 안내만 담는다
        DB-->>RC: commit
    end
    NS->>SMS: afterCommit SMS 1회

    Admin->>API: GET /api/admin/payments/review-required
    API-->>Admin: 목록. 자동구매 항목은 조회 자식 5건, 수동·제안 항목은 조회 자식 0건으로 표시
    opt 추가 근거가 필요한 경우
        rect rgb(255, 244, 229)
            Note over API,FIN: 근거 조회만. 원 작업을 부모로 하는 HISTORY_LOOKUP 자식 1건. 승인 재호출 0회
            API->>FIN: inquireSubscriptionHistory subscriptionId
            FIN-->>API: 이력 근거
        end
    end
    Admin->>API: POST /api/admin/payments/33012/reconcile with listingVersion, outcome, note
    alt outcome 이 SUCCEEDED
        rect rgb(226, 240, 255)
            Note over API,NS: 확정 트랜잭션. AP-PAY-003 과 동일한 결과
            API->>DB: payment REVIEW_REQUIRED → SUCCEEDED
            API->>OS: 주문 확정 요청
            OS->>DB: order 생성 status=PAID
            API->>DB: listing PAYMENT_PENDING → SOLD
            API->>DB: agent PAYMENT_PENDING → DONE
            API->>DB: 소유 financial_operation REVIEW_REQUIRED → SUCCEEDED
            API->>NS: 확정 알림 저장
            DB-->>API: commit
        end
    else outcome 이 FAILED
        rect rgb(226, 240, 255)
            Note over API,NS: 확정 트랜잭션. AP-PAY-004 와 동일한 결과
            API->>DB: payment REVIEW_REQUIRED → FAILED
            API->>DB: listing PAYMENT_PENDING → AVAILABLE
            API->>DB: agent PAYMENT_PENDING → PAYMENT_FAILED
            API->>DB: 소유 financial_operation REVIEW_REQUIRED → FAILED
            API->>NS: 실패 알림 저장
            DB-->>API: commit
        end
        API->>LM: 커밋 이후 그 매물에 대한 다음 후보 매칭 실행
    end
    NS->>SMS: afterCommit SMS 1회
    API-->>Admin: 200 OK. 관리자 전용 상태를 새로 만들지 않는다. AP-REC-001
```

확정 사항

- 트랜잭션 경계: 보류 트랜잭션과 관리자 확정 트랜잭션. 조회는 모두 트랜잭션 밖이다.
- 외부 호출 횟수: 이력 조회 5회 + 관리자 근거 조회 최대 1회, 승인 **0회**, SMS는 보류 1회와 확정 1회.
- 상태 소유자: `payment UNKNOWN → REVIEW_REQUIRED`는 대사 스케줄러, `REVIEW_REQUIRED → SUCCEEDED|FAILED`와 그에 딸린 `listing`·`agent` 전이는 관리자다.

---

## 3. 보상과 동시성

> SEQ-08은 승인이 성공한 뒤 로컬 확정이 끝내 실패했을 때, 카드 취소가 아니라 계좌 환불 이체로 상쇄하는 보상 경로를 보인다. 요구사항: AP-PAY-008, AP-ORDER-007, AP-ORDER-008, AP-REC-002, AP-NOTIFY-001.

### SEQ-08 승인 후 DB 확정 실패와 환불 이체 보상
```mermaid
sequenceDiagram
%% SEQ-08 승인 후 DB 확정 실패와 환불 이체 보상
    autonumber
    participant PO as PaymentOrchestrator
    participant FIN as SSAFY Financial API
    participant DB as MySQL
    participant RV as ApprovalRecoveryService
    participant OS as OrderService
    participant NS as NotificationService
    participant API as GETIT API
    actor Buyer as 구매자

    rect rgb(255, 244, 229)
        Note over PO,FIN: 외부 호출 구간 — DB 트랜잭션 밖. 승인 1회
        PO->>FIN: paySubscriptionNow subscriptionId, amount, payDate
        FIN-->>PO: H0000 명확한 성공
    end
    rect rgb(226, 240, 255)
        Note over PO,DB: 결과 트랜잭션 시도. 커밋 실패
        PO->>DB: payment SUCCEEDED, order PAID, listing SOLD, agent DONE
        DB--xPO: 커밋 실패. 전체 롤백
    end
    Note over PO,DB: 승인은 이미 성공했으므로 재승인은 어떤 경우에도 하지 않는다. financial_operation 은 SUCCEEDED 로 남는다

    PO->>RV: 확정 실패 감지. 복구 작업 인계
    loop 확정 재시도. 외부 호출 0회
        RV->>DB: 같은 네 상태를 다시 원자적으로 기록 시도
        alt 재시도 성공
            DB-->>RV: commit. AP-PAY-003 과 동일한 결과로 종료
        else 계속 실패
            RV->>RV: 다음 재시도
        end
    end

    Note over RV,Buyer: 끝내 완성할 수 없을 때만 보상 환불로 넘어간다
    rect rgb(226, 240, 255)
        Note over RV,DB: 보상 환불 생성 트랜잭션
        RV->>DB: INSERT refund status=REQUESTED, order_id=NULL, payment_id=원 결제 참조, cause=APPROVAL_COMPENSATION, amount=payment.total_amount
        DB-->>RV: commit
    end
    alt 구매자 인증 계좌 없음
        RV->>NS: 계좌 연결 안내 알림 저장. refund 는 REQUESTED 로 보류
        NS-->>Buyer: 1원 인증으로 환불 수취 계좌를 연결해 달라는 안내
        Buyer->>API: POST /api/linked-accounts 로 계좌 연결
        Buyer->>API: POST /api/linked-accounts/{linkedAccountId}/verify 로 1원 인증코드 제출
        Note over API,FIN: 두 호출의 마커와 openAccountAuth·checkAuthCode 절차는 SEQ-14 1단계와 동일하다
        rect rgb(226, 240, 255)
            Note over API,DB: 인증 완료 트랜잭션. 이 커밋 이후의 내부 트리거가 보류를 해소한다
            API->>DB: linked_account.verified_at=now
            API->>DB: 보류된 refund 에 linked_account_id 바인딩
            DB-->>API: commit
        end
        Note over RV,DB: 보류 해소는 이체 재발행이 아니라 최초 이체다
    else 구매자 인증 계좌 있음
        rect rgb(226, 240, 255)
            Note over RV,DB: 계좌 바인딩 트랜잭션
            RV->>DB: refund.linked_account_id 바인딩
            DB-->>RV: commit
        end
    end
    rect rgb(226, 240, 255)
        Note over RV,DB: durable 시작 마커 트랜잭션
        RV->>DB: INSERT financial_operation owner=REFUND type=ACCOUNT_TRANSFER parent=NULL status=PREPARED, provider_request_id, 새 20자리 기관거래고유번호
        RV->>DB: UPDATE status=STARTED, request_started_at=now
        DB-->>RV: commit
    end
    rect rgb(255, 244, 229)
        Note over RV,FIN: 외부 호출 구간 — DB 트랜잭션 밖. 이체 1회. 카드 거래 취소 0회
        RV->>FIN: updateDemandDepositAccountTransfer 플랫폼 정산 계좌에서 구매자 인증 계좌로 전액. summary 에 provider_request_id 기록
        FIN-->>RV: REC 출금·입금 두 레그의 transactionUniqueNo
    end
    rect rgb(226, 240, 255)
        Note over RV,NS: 상쇄 트랜잭션. 세 상태를 원자적으로 기록한다
        RV->>DB: refund REQUESTED → SUCCEEDED
        RV->>DB: payment SUCCEEDED → CANCELLED. 환불 완료로 결제가 상쇄되었다는 뜻이며 카드 거래 취소가 아니다
        RV->>DB: listing PAYMENT_PENDING → AVAILABLE. 매물 재공개
        RV->>DB: agent PAYMENT_PENDING → PAYMENT_FAILED. 이 전이가 없으면 에이전트가 영원히 PAYMENT_PENDING 에 갇히고 지연 해지도 끝나지 않는다. ERD 5.2
        RV->>OS: 주문은 처음부터 만들어지지 않았다. order 0건
        RV->>NS: 보상 환불 알림 저장
        DB-->>RV: commit
    end
    opt 이체 응답 유실
        rect rgb(226, 240, 255)
            Note over RV,DB: 미확정 기록과 자식 조회 작업 마커. 외부 호출보다 먼저 커밋한다
            RV->>DB: refund REQUESTED → UNKNOWN, 작업 STARTED → UNKNOWN. 두 번째 이체를 발행하지 않는다
            RV->>DB: INSERT financial_operation HISTORY_LOOKUP parent=ACCOUNT_TRANSFER, 새 기관거래고유번호, PREPARED → STARTED
            DB-->>RV: commit
        end
        rect rgb(255, 244, 229)
            Note over RV,FIN: 외부 호출 구간 — 조회 전용
            RV->>FIN: inquireTransactionHistoryList 기간 조회. summary 의 provider_request_id 로 원거래 판별
            FIN-->>RV: 대사 결과
        end
        rect rgb(226, 240, 255)
            Note over RV,DB: 대사 결과 트랜잭션
            RV->>DB: refund UNKNOWN → SUCCEEDED 또는 FAILED. 계속 판별 불가면 REVIEW_REQUIRED 로 보류하고 관리자가 해소한다. AP-ORDER-008
            DB-->>RV: commit
        end
    end
```

확정 사항

- 트랜잭션 경계는 여섯 개다. 실패한 결과 트랜잭션, 확정 재시도, 환불 생성, 계좌 바인딩(또는 인증 완료), 마커, 상쇄 확정. 유실 경로에서는 미확정 기록과 대사 결과 트랜잭션이 더해진다.
- 외부 호출 횟수: 승인 1회(성공 상태 유지), 확정 재시도에 **0회**, 보상 환불 이체 1회, 카드 취소 **0회**. 유실 시 조회 전용 대사만 추가된다.
- 상태 소유자: `refund (신규) → REQUESTED`와 `REQUESTED → SUCCEEDED`는 환불 서비스, `payment SUCCEEDED → CANCELLED`도 환불 서비스, `listing PAYMENT_PENDING → AVAILABLE`과 `agent PAYMENT_PENDING → PAYMENT_FAILED`는 보상 환불 복구 서비스다(ERD §5.1·§5.2).
- 상쇄 트랜잭션이 에이전트를 `PAYMENT_FAILED`로 종결하므로 이 결제수단에 걸려 있던 **지연 해지도 그 시점에 마무리된다**(API `DELETE /api/payment-methods/{id}` 부수 효과 3, SEQ-12).

> SEQ-09는 세 경로가 같은 매물 행 잠금을 두고 경쟁할 때 누가 이기고 진 쪽이 금융망을 호출하지 않은 채 어떻게 끝나는지를 보인다. 요구사항: AP-MATCH-008, AP-PAY-009, AP-PAY-010, AP-TEST-001.

### SEQ-09 자동매칭·수동구매·두 서버가 한 매물 경쟁
```mermaid
sequenceDiagram
%% SEQ-09 자동매칭·수동구매·두 서버가 한 매물 경쟁
    autonumber
    actor Seller as 판매자
    participant SA as 서버A
    actor MB as 수동 구매자
    participant SB as 서버B 수동구매 API
    participant SC as 서버C 복구 스캔 매처
    participant DB as MySQL
    participant FIN as SSAFY Financial API

    par 자동 매칭 레인 — 매물 등록·수정 트리거
        Seller->>SA: 매물 등록 또는 수정
        rect rgb(226, 240, 255)
            Note over SA,DB: 등록·수정 트랜잭션이 매물 행 잠금을 보유한 채 매칭까지 실행한다
            SA->>DB: SELECT listing FOR UPDATE. 잠금 획득
            SA->>DB: UPDATE agent SET status=PAYMENT_PENDING WHERE id=:A AND status=ACTIVE. 영향 행 1
            SA->>DB: listing AVAILABLE → PAYMENT_PENDING, payment REQUESTED 생성
            DB-->>SA: commit. 잠금 해제
        end
    and 수동 구매 레인
        MB->>SB: POST /api/listings/5120/purchase with cardNo, cvc, expectedUnitPrice
        SB->>DB: SELECT listing FOR UPDATE. 잠금 대기
    and 두 번째 자동 매처 레인
        SC->>DB: SELECT listing FOR UPDATE. 잠금 대기
    end

    Note over SA,SC: 등록·수정 트랜잭션이 이미 잠금을 보유했으므로 그 경쟁에서는 자동 매칭이 항상 이긴다. AP-MATCH-008
    DB-->>SB: 잠금 획득. listing.status = PAYMENT_PENDING
    SB->>SB: 바뀐 상태를 보고 종료. 금융망 호출 0회
    SB-->>MB: 409 LISTING_NOT_AVAILABLE. createCreditCardTransaction 미호출
    DB-->>SC: 잠금 획득. listing.status = PAYMENT_PENDING
    SC->>SC: 첫 줄에서 종료. 후보 에이전트에게 알림을 보내지 않는다

    rect rgb(255, 244, 229)
        Note over SA,FIN: 외부 호출 구간 — 승리한 경로만 승인 1회. 중복 승인 0회
        SA->>FIN: paySubscriptionNow subscriptionId, amount, payDate
        FIN-->>SA: 명확한 성공
    end
    rect rgb(226, 240, 255)
        Note over SA,DB: 결과 트랜잭션. 유일 제약이 마지막 방어선이다
        SA->>DB: payment SUCCEEDED, order PAID, listing SOLD, agent DONE
        Note right of DB: ux_order_listing 매물당 주문 1건, ux_order_payment 결제당 주문 1건, ux_payment_agent 와 ux_order_agent 에이전트당 1건, ux_payment_institution_tx 기관거래고유번호 유일
        DB-->>SA: commit
    end
    Note over SB,SC: 일반 경쟁 — 에이전트 트리거 매칭·복구 스캔·두 수동 구매자끼리는 먼저 매물 행 잠금을 잡은 쪽이 이기고 진 쪽은 바뀐 상태를 보고 종료한다
    Note over MB,SB: 같은 멱등키·같은 지문의 재요청은 원 응답을 재생하고 새 결제를 만들지 않는다. 다른 지문은 409 IDEMPOTENCY_KEY_REUSED 다. AP-PAY-009
```

확정 사항

- 트랜잭션 경계: 승자의 등록·매칭·선점 트랜잭션 하나와 결과 트랜잭션 하나. 패자는 잠금 획득 후 상태 확인만 하고 자기 트랜잭션을 끝낸다.
- 외부 호출 횟수: 승자 승인 1회. **패자 두 경로 모두 0회** — 수동 구매자는 `createCreditCardTransaction`을 호출하기 전에 409로 끝나고, 두 번째 매처는 첫 줄에서 종료한다.
- 상태 소유자: `listing`과 `agent`, `payment`의 전이는 잠금을 보유한 매칭 서비스 한 곳뿐이며, 유일 제약이 애플리케이션 로직 밖의 마지막 방어선이다.

> SEQ-10은 서로 다른 두 매물이 같은 에이전트를 동시에 선택했을 때 조건부 갱신 한 줄이 승자를 결정한다는 것을 보인다. 요구사항: AP-MATCH-008, AP-PAY-009, AP-TEST-001.

### SEQ-10 두 매물이 한 에이전트 경쟁
```mermaid
sequenceDiagram
%% SEQ-10 두 매물이 한 에이전트 경쟁
    autonumber
    participant M1 as 매처1 매물 L1
    participant M2 as 매처2 매물 L2
    participant DB as MySQL
    participant PO as PaymentOrchestrator
    participant FIN as SSAFY Financial API

    Note over M1,M2: L1 과 L2 는 서로 다른 행이므로 두 매처 모두 각자의 매물 행 잠금을 동시에 획득한다
    par 매처1
        rect rgb(226, 240, 255)
            Note over M1,DB: L1 선점 트랜잭션
            M1->>DB: SELECT listing L1 FOR UPDATE. AVAILABLE 확인
            M1->>DB: 후보 에이전트 조회. 1순위는 에이전트 A
            M1->>DB: UPDATE agent SET status=PAYMENT_PENDING WHERE id=:A AND status=ACTIVE
            DB-->>M1: 영향 행 1. 계속 진행
            M1->>DB: listing L1 PAYMENT_PENDING, payment REQUESTED 생성
            DB-->>M1: commit
        end
    and 매처2
        rect rgb(226, 240, 255)
            Note over M2,DB: L2 선점 트랜잭션
            M2->>DB: SELECT listing L2 FOR UPDATE. AVAILABLE 확인
            M2->>DB: 후보 에이전트 조회. 1순위는 같은 에이전트 A
            M2->>DB: UPDATE agent SET status=PAYMENT_PENDING WHERE id=:A AND status=ACTIVE
            DB-->>M2: 영향 행 0. 이미 PAYMENT_PENDING
            M2->>M2: 해당 후보를 건너뛴다
            alt 다음 후보 에이전트 있음
                M2->>DB: UPDATE agent SET status=PAYMENT_PENDING WHERE id=:B AND status=ACTIVE
                M2->>DB: listing L2 PAYMENT_PENDING, payment REQUESTED 생성
            else 후보 전원 탈락
                M2->>DB: 아무 상태도 바꾸지 않는다. listing L2 는 AVAILABLE 유지
                Note right of M2: 금융망 호출 0회. 다음 트리거나 복구 스캔에서 재시도
            end
            DB-->>M2: commit
        end
    end
    rect rgb(255, 244, 229)
        Note over M1,FIN: 외부 호출 구간 — 에이전트 A 승인 1회. 이중 승인 0회
        M1->>PO: 승인 위임
        PO->>FIN: paySubscriptionNow subscriptionId, amount, payDate
        FIN-->>PO: 결과
    end
    Note over M2,DB: ux_payment_agent 와 ux_order_agent 가 에이전트당 결제·성공 주문 하나를 마지막으로 보장한다. AP-PAY-009
    Note over M1,FIN: 조건부 갱신을 통과한 트랜잭션만 결제를 계속한다. 에이전트 행에는 조회 잠금을 걸지 않는다
```

확정 사항

- 트랜잭션 경계: 매물마다 독립된 선점 트랜잭션 두 개.
- 외부 호출 횟수: 승자 1회. 패한 매처는 다음 후보가 있으면 그 후보로 1회, 없으면 **0회**.
- 상태 소유자: `agent ACTIVE → PAYMENT_PENDING`은 매칭 서비스이고, 조건부 `UPDATE`의 영향 행이 1인 트랜잭션만 계속한다. 0행이면 후보를 건너뛴다.

> SEQ-11은 만료 스케줄러와 매칭 선점이 같은 에이전트를 두고 경쟁할 때 `PAYMENT_PENDING`이 우선한다는 것을 보인다. 요구사항: AP-REC-003, AP-REG-005, AP-MATCH-008.

### SEQ-11 만료와 PAYMENT_PENDING 경쟁
```mermaid
sequenceDiagram
%% SEQ-11 만료와 PAYMENT_PENDING 경쟁
    autonumber
    participant EX as AgentExpiryScheduler
    participant LM as ListingMatchingService
    participant DB as MySQL
    participant PO as PaymentOrchestrator
    participant NS as NotificationService
    actor Buyer as 구매자
    participant API as GETIT API

    EX->>DB: ix_agent_expiry 스캔. min 만료시각과 마지막 회차 시작시각 중 빠른 값이 경과한 행 조회
    Note over EX,LM: 두 경로가 같은 agent 행에 조건부 갱신을 시도한다. 정확히 하나만 영향 행 1을 얻는다
    alt 매칭이 먼저 조건부 갱신에 성공
        par 매칭 레인
            rect rgb(226, 240, 255)
                Note over LM,DB: 선점 트랜잭션. 매물 행 잠금 보유
                LM->>DB: UPDATE agent SET status=PAYMENT_PENDING WHERE id=:id AND status=ACTIVE
                DB-->>LM: 영향 행 1
                LM->>DB: listing PAYMENT_PENDING, payment REQUESTED 생성
                DB-->>LM: commit
            end
        and 만료 레인
            rect rgb(226, 240, 255)
                Note over EX,DB: 만료 트랜잭션. 상태 소유자 = 만료 스케줄러
                EX->>DB: UPDATE agent SET status=EXPIRED WHERE id=:id AND status=ACTIVE
                DB-->>EX: 영향 행 0. 만료 스케줄러는 PAYMENT_PENDING 에이전트를 건드리지 않는다
                DB-->>EX: commit. 아무 상태도 바꾸지 않는다
            end
        end
        LM->>PO: 카드 승인 1회
        PO->>DB: 결과 확정. agent 는 DONE 또는 PAYMENT_FAILED 로 종결한다
        Note over EX,PO: 만료 시각이 지났더라도 진행 중 승인은 그대로 확정한다. EXPIRED 로 되돌리지 않는다
    else 만료가 먼저 조건부 갱신에 성공
        par 만료 레인
            rect rgb(226, 240, 255)
                Note over EX,NS: 만료 트랜잭션
                EX->>DB: UPDATE agent SET status=EXPIRED WHERE id=:id AND status=ACTIVE
                DB-->>EX: 영향 행 1. agent ACTIVE → EXPIRED
                EX->>NS: 만료 알림 저장
                NS->>DB: INSERT notification
                DB-->>EX: commit
            end
        and 매칭 레인
            rect rgb(226, 240, 255)
                Note over LM,DB: 선점 트랜잭션
                LM->>DB: UPDATE agent SET status=PAYMENT_PENDING WHERE id=:id AND status=ACTIVE
                DB-->>LM: 영향 행 0. 후보를 건너뛴다
                LM->>DB: listing 은 AVAILABLE 유지. payment 미생성
                DB-->>LM: commit
            end
        end
        EX->>NS: afterCommit 만료 SMS 발송
        Note over LM,PO: 이 경로의 금융망 호출은 0회다
    end

    Buyer->>API: PAYMENT_PENDING 에이전트에 수정·연장·취소 요청
    API-->>Buyer: 409 상태 충돌. status 와 version 을 바꾸지 않는다. AP-REG-005
    Note over EX,API: 종결 상태 DONE·PAYMENT_FAILED·PAYMENT_METHOD_INVALID·CANCELLED·EXPIRED 에서 나가는 전이는 없다
```

확정 사항

- 트랜잭션 경계: 만료 트랜잭션과 선점 트랜잭션이 독립적으로 같은 행에 조건부 갱신을 시도하고, 정확히 하나만 1행을 얻는다.
- 외부 호출 횟수: 만료 처리 자체는 **0회**. 매칭이 이겼을 때만 승인 1회.
- 상태 소유자: `agent ACTIVE → EXPIRED`는 만료 스케줄러, `ACTIVE → PAYMENT_PENDING`은 매칭 서비스, `PAYMENT_PENDING → DONE|PAYMENT_FAILED`는 결제 결과 서비스다.

---

## 4. 결제수단 종료와 알림

> SEQ-12는 진행 중 결제를 보호하기 위한 지연 해지, 해지 마커, 그리고 응답 유실 시 효과 멱등 재호출 한 번으로만 판별하는 복구를 보인다. 요구사항: AP-REG-008, AP-REG-005, AP-NOTIFY-001, AP-NOTIFY-003.

### SEQ-12 자동결제 카드 해지
```mermaid
sequenceDiagram
%% SEQ-12 자동결제 카드 해지
    autonumber
    actor Buyer as 구매자
    participant API as GETIT API
    participant DB as MySQL
    participant PO as PaymentOrchestrator
    participant RVK as RevocationFinalizer
    participant FIN as SSAFY Financial API
    participant NS as NotificationService
    participant SMS as SMS Provider

    Buyer->>API: DELETE /api/payment-methods/7?version=0 + Idempotency-Key
    rect rgb(226, 240, 255)
        Note over API,DB: TX1 결제수단 행 잠금과 참조 에이전트 정리. 외부 호출 0회
        API->>DB: SELECT payment_method FOR UPDATE. status=ACTIVE 와 version 일치 확인
        API->>DB: ix_agent_payment_method 로 참조 에이전트 조회
        API->>DB: ACTIVE 에이전트 → PAYMENT_METHOD_INVALID, 각 version 1 증가
        alt PAYMENT_PENDING 에이전트가 하나라도 있음
            API->>DB: revocation_requested_at=now 기록. payment_method 는 ACTIVE 유지, version 1 증가
            Note right of DB: 이 시점부터 새 에이전트는 이 결제수단을 선택할 수 없다. 제공자 해지 호출은 하지 않는다
            DB-->>API: commit
            API-->>Buyer: 200 OK revocation=DEFERRED, deferredAgentIds 포함
        else 지연 사유 없음
            DB-->>API: commit
        end
    end

    Note over PO,RVK: 지연된 경우 — 진행 중 결제가 확정될 때까지 기다린다. AP-REG-005
    PO->>DB: PAYMENT_PENDING 결제가 SUCCEEDED 또는 FAILED 로 확정. agent 는 DONE 또는 PAYMENT_FAILED 로 종결
    PO->>RVK: 확정 직후 내부 트리거. ix_payment_method_revocation 로 대상 조회
    Note over RVK,DB: revocation_requested_at 이 영속되므로 서버가 재시작해도 이어진다

    rect rgb(226, 240, 255)
        Note over RVK,DB: TX2 durable 해지 마커
        RVK->>DB: INSERT financial_operation owner=PAYMENT_METHOD type=SUBSCRIPTION_CANCEL parent=NULL status=PREPARED, provider_request_id, 새 20자리 기관거래고유번호
        RVK->>DB: UPDATE status=STARTED, request_started_at=now
        DB-->>RVK: commit
    end
    rect rgb(255, 244, 229)
        Note over RVK,FIN: 외부 호출 구간 — DB 트랜잭션 밖. 해지 mutation 1회
        RVK->>FIN: cancelSubscription subscriptionId
        alt 성공 또는 E4037 이미 해지
            FIN-->>RVK: 해지 확인
        else 응답 유실
            FIN--xRVK: 타임아웃
        end
    end
    opt 응답 유실 — 효과 멱등 재호출 최대 1회
        rect rgb(226, 240, 255)
            Note over RVK,DB: 자식 작업 마커 트랜잭션. 외부 재호출보다 먼저 커밋한다
            RVK->>DB: INSERT financial_operation SUBSCRIPTION_CANCEL parent=원 해지 작업, 새 기관거래고유번호, 같은 subscriptionId, status=PREPARED
            RVK->>DB: UPDATE status=STARTED, request_started_at=now
            DB-->>RVK: commit
        end
        rect rgb(255, 244, 229)
            Note over RVK,FIN: 외부 호출 구간 — DB 트랜잭션 밖. 재호출 1회
            RVK->>FIN: cancelSubscription subscriptionId
            alt E4037 이미 해지
                FIN-->>RVK: 원 요청 도달 확인. 해지 효과가 중복 적용되지 않으므로 mutation 반복이 아니다
            else 여전히 판별 불가
                FIN--xRVK: 미확정
                Note over RVK,FIN: 작업 UNKNOWN 유지. payment_method 는 ACTIVE 로 남고 복구 서비스가 인계한다. 503 PROVIDER_RESULT_UNKNOWN
            end
        end
    end
    rect rgb(226, 240, 255)
        Note over RVK,NS: TX3 해지 확정
        RVK->>DB: payment_method ACTIVE → REVOKED
        RVK->>DB: financial_operation STARTED → SUCCEEDED
        RVK->>NS: 해지 알림 저장. 종료된 에이전트는 개수로만 표기하고 제공자 식별자를 넣지 않는다
        DB-->>RVK: commit
    end
    NS->>SMS: afterCommit SMS 1회
```

확정 사항

- 트랜잭션 경계는 세 개다. 참조 에이전트 정리, 해지 마커, 해지 확정. 지연된 경우 TX2와 TX3은 결제 확정 뒤로 미뤄지고, 유실 복구 경로에서는 자식 `SUBSCRIPTION_CANCEL` 마커 트랜잭션이 **재호출보다 먼저** 커밋된다.
- 외부 호출 횟수: 해지 1회, 유실 시 효과 멱등 재호출 최대 1회, SMS 1회. 지연 판정 시점의 제공자 호출은 **0회**.
- 상태 소유자: `agent ACTIVE → PAYMENT_METHOD_INVALID`는 결제수단 해지 서비스, `payment_method ACTIVE → REVOKED`는 해지 마무리 작업, `financial_operation` 전이는 금융망 연동 서비스다.
- 지연 해지의 해소 조건은 "`PAYMENT_PENDING` 에이전트가 종결할 것" 하나다. 승인 후 확정 불가로 보상 환불이 끝나는 경로도 에이전트를 `PAYMENT_FAILED`로 종결하므로(SEQ-08, ERD §5.2 `보상 환불 복구 서비스` 행) 같은 트리거로 마무리된다. **`PAYMENT_PENDING`에서 나가는 전이가 `DONE`과 `PAYMENT_FAILED` 둘뿐이므로 지연 해지가 영구히 남는 경우는 없다.**

> SEQ-13은 웹 알림이 결과 트랜잭션 안에 저장되고 SMS는 커밋 이후에 나가며, SMS 실패가 거래 상태를 전혀 바꾸지 않음을 보인다. 요구사항: AP-NOTIFY-001, AP-NOTIFY-002, AP-NOTIFY-003, AP-TEST-004.

### SEQ-13 커밋 후 SMS 실패
```mermaid
sequenceDiagram
%% SEQ-13 커밋 후 SMS 실패
    autonumber
    participant PO as PaymentOrchestrator
    participant DB as MySQL
    participant NS as NotificationService
    participant SMS as SMS Provider
    actor Buyer as 구매자

    rect rgb(226, 240, 255)
        Note over PO,NS: 결과 트랜잭션. 웹 알림 저장은 트랜잭션 안이다
        PO->>DB: payment SUCCEEDED, order PAID, listing SOLD, agent DONE
        PO->>NS: 체결 알림 저장 요청
        NS->>DB: INSERT notification. 본문에 제공자 원문 payload·카드번호·CVC·기관 인증정보·정기결제 식별자를 넣지 않는다
        DB-->>PO: commit
    end
    Note over PO,DB: 상태 소유자는 결제 결과 서비스이며 이 커밋으로 네 상태가 확정된다

    NS->>SMS: afterCommit 발송 1회. 로그인한 구매자만 볼 수 있는 주문 상세 URL 포함
    SMS--xNS: 발송 실패
    NS->>NS: 실패를 로그로 남기고 종료. 재시도로 상태를 바꾸지 않는다
    Note over NS,DB: 롤백 0회. payment SUCCEEDED·order PAID·listing SOLD·agent DONE 이 모두 그대로 유지된다. notification 행도 유지된다. AP-NOTIFY-002
    Buyer->>DB: 웹 알림함 조회
    DB-->>Buyer: 같은 내용의 알림 확인. SMS 는 보조 채널이며 거래 상태의 원본이 아니다

    Note over PO,SMS: 대조 경로 — 결과 트랜잭션이 롤백된 경우
    rect rgb(226, 240, 255)
        Note over PO,NS: 롤백되는 트랜잭션
        PO->>DB: 상태 기록 시도
        PO->>NS: 알림 저장 요청
        NS->>DB: INSERT notification
        DB--xPO: 예외로 전체 롤백
    end
    Note over NS,SMS: 롤백된 트랜잭션은 notification 0건이고 afterCommit 이 실행되지 않으므로 SMS 발송 0회다. AP-NOTIFY-001
    Note over PO,SMS: 실패 알림은 재등록 안내, 확인 대기 알림은 관리자 확인 중 안내만 담는다. AP-NOTIFY-003
```

확정 사항

- 트랜잭션 경계: 결과 트랜잭션 하나. SMS 발송은 그 밖의 `afterCommit`이다.
- 외부 호출 횟수: SMS 1회 실패, 재승인 **0회**, 롤백 경로에서는 SMS **0회**.
- 상태 소유자: `notification`은 결과 트랜잭션의 주체가 함께 쓰고, SMS 실패는 어떤 상태의 소유자도 아니므로 아무 전이도 만들지 않는다.

---

## 5. 정산과 환불

> SEQ-14는 1원 인증으로 확보한 판매자 인증 계좌, 구매확정·자동확정의 원자적 정산 생성, 그리고 마커 이후 조회 전용으로만 복구하는 정산 이체를 보인다. 요구사항: AP-ORDER-001, AP-ORDER-002, AP-ORDER-003, AP-ORDER-004, AP-ORDER-008, AP-REG-008, AP-REC-001.

### SEQ-14 구매확정·자동확정과 판매자 정산
```mermaid
sequenceDiagram
%% SEQ-14 구매확정·자동확정과 판매자 정산
    autonumber
    actor Seller as 판매자
    actor Buyer as 구매자
    participant API as GETIT API
    participant DB as MySQL
    participant AC as AutoConfirmScheduler
    participant ST as SettlementTransferService
    participant FIN as SSAFY Financial API
    participant NS as NotificationService
    actor Admin as 관리자

    Note over Seller,FIN: 1단계 — 판매자 연결계좌 1원 인증. AP-REG-008
    Seller->>API: POST /api/linked-accounts with bankCode, accountNo, holderName
    rect rgb(226, 240, 255)
        Note over API,DB: 계좌 행 커밋. verified_at=NULL 이면 이체 대상이 아니다
        API->>DB: INSERT linked_account verified_at=NULL
        API->>DB: INSERT financial_operation owner=LINKED_ACCOUNT type=ACCOUNT_AUTH_OPEN parent=NULL, 새 기관거래고유번호, PREPARED → STARTED
        DB-->>API: commit
    end
    rect rgb(255, 244, 229)
        Note over API,FIN: 외부 호출 구간 — 1원 송금 1회
        API->>FIN: openAccountAuth accountNo, authText
        FIN-->>API: 송금 결과
    end
    Seller->>API: POST /api/linked-accounts/12/verify with authCode
    rect rgb(226, 240, 255)
        Note over API,DB: 검증 자식 작업 마커
        API->>DB: INSERT financial_operation ACCOUNT_AUTH_CHECK parent=ACCOUNT_AUTH_OPEN, 새 기관거래고유번호, PREPARED → STARTED
        DB-->>API: commit
    end
    rect rgb(255, 244, 229)
        Note over API,FIN: 외부 호출 구간 — 검증 1회. A1086 은 원 요청 미도달, A1087 과 A1088 은 도달을 뜻하므로 송금을 반복하지 않고 판별한다
        API->>FIN: checkAuthCode accountNo, authText, authCode
        FIN-->>API: 검증 성공
    end
    rect rgb(226, 240, 255)
        API->>DB: linked_account.verified_at=now. authCode 는 저장하지 않고 즉시 폐기
        DB-->>API: commit
    end

    Note over Buyer,AC: 2단계 — 확정. 카드 승인금은 이 시점까지 논리적 에스크로다. AP-ORDER-001
    alt 구매자 구매확정
        Buyer->>API: POST /api/orders/9107/confirm with version + Idempotency-Key
        rect rgb(226, 240, 255)
            Note over API,DB: 확정 트랜잭션. 외부 호출 0회. AP-ORDER-002
            API->>DB: order PAID 또는 TICKET_SENT → CONFIRMED, version 1 증가
            API->>DB: INSERT settlement status=REQUESTED, amount=order.total_amount, 수수료 0원, linked_account_id 바인딩, provider_request_id UUID 와 institution_tx_id 20자리 난수 배정. ERD 3.11 은 두 컬럼을 NOT NULL 로 둔다
            DB-->>API: commit
        end
    else 자동확정 스케줄러
        AC->>DB: ix_order_autoconfirm 스캔. 회차 시작시각 더하기 24시간 경과, DISPUTED 제외. AP-ORDER-003
        rect rgb(226, 240, 255)
            Note over AC,DB: 확정 트랜잭션. 발송 표시 시각은 자동확정 시각을 바꾸지 않는다
            AC->>DB: order → CONFIRMED, settlement REQUESTED 생성. provider_request_id 와 institution_tx_id 를 같은 트랜잭션에서 배정
            DB-->>AC: commit
        end
    end

    Note over ST,FIN: 3단계 — 정산 이체. AP-ORDER-004, AP-ORDER-008
    rect rgb(226, 240, 255)
        Note over ST,DB: durable 시작 마커. settlement 행에 이미 있는 마커 값을 확인하고 이체 시작 시각을 커밋한다
        ST->>DB: INSERT financial_operation owner=SETTLEMENT type=ACCOUNT_TRANSFER parent=NULL status=PREPARED. settlement 의 provider_request_id·institution_tx_id 를 그대로 쓴다
        Note right of DB: 마커 3개 컬럼은 현재 유효한 이체 시도를 가리킨다. 첫 시도는 확정 트랜잭션이 배정한 값을 그대로 쓰고, FAILED 재시도만 새 PREPARED 작업의 새 기관거래고유번호로 이 컬럼을 갱신한다. ERD 3.12
        ST->>DB: UPDATE financial_operation status=STARTED, settlement.provider_request_started_at=now
        DB-->>ST: commit
    end
    rect rgb(255, 244, 229)
        Note over ST,FIN: 외부 호출 구간 — DB 트랜잭션 밖. 이체 정확히 1회
        ST->>FIN: updateDemandDepositAccountTransfer 플랫폼 정산 계좌에서 판매자 인증 계좌로 총액. summary 에 settlement.provider_request_id 기록
        alt 명확한 성공
            FIN-->>ST: REC 출금·입금 두 레그의 transactionUniqueNo
        else 명확한 실패
            FIN-->>ST: A1014 잔액 부족 또는 A1016 한도 초과
        else 응답 유실
            FIN--xST: 타임아웃
        end
    end
    rect rgb(226, 240, 255)
        Note over ST,DB: 이체 결과 트랜잭션. 외부 호출이 끝난 뒤에 상태를 기록한다
        alt 명확한 성공
            ST->>DB: settlement REQUESTED → SUCCEEDED, provider_transaction_id 저장, 작업 STARTED → SUCCEEDED
        else 명확한 실패
            ST->>DB: settlement REQUESTED → FAILED, 작업 STARTED → FAILED. order CONFIRMED 는 되돌리지 않는다
            Note over ST,DB: 계좌 수정 후 재시도는 원 작업을 부모로 하는 새 PREPARED ACCOUNT_TRANSFER 와 새 기관거래고유번호로만 한다. 원 실패 작업은 재전송하지 않는다
            Note over ST,DB: 플랫폼측 실패인 A1014 잔액 부족과 A1016·A1017 한도 초과는 판매자가 할 일이 없다. 정산·환불 복구 서비스가 ix_settlement_recovery 로 FAILED 를 스캔해 백오프 후 같은 규칙의 새 PREPARED ACCOUNT_TRANSFER 로 재시도한다. API 6.2
        else 응답 유실
            ST->>DB: settlement REQUESTED → UNKNOWN, 작업 STARTED → UNKNOWN. 마커가 있으므로 두 번째 이체를 발행하지 않는다
        end
        DB-->>ST: commit
    end
    opt UNKNOWN 복구. 서버 재시작 후에도 동일
        rect rgb(226, 240, 255)
            Note over ST,DB: 자식 조회 작업 마커 트랜잭션
            ST->>DB: INSERT financial_operation HISTORY_LOOKUP parent=ACCOUNT_TRANSFER, 새 기관거래고유번호, PREPARED → STARTED
            Note right of DB: 조회의 새 봉투 ID 는 settlement 의 마커 3개 컬럼을 덮어쓰지 않고 자기 작업 행에만 남는다
            DB-->>ST: commit
        end
        rect rgb(255, 244, 229)
            Note over ST,FIN: 외부 호출 구간 — 조회 전용. 원거래 상관 축은 summary 에 기록한 provider_request_id 다
            ST->>FIN: inquireTransactionHistoryList 플랫폼 계좌, 기간
            FIN-->>ST: summary 매칭 결과
        end
        rect rgb(226, 240, 255)
            Note over ST,DB: 대사 결과 트랜잭션
            alt 원거래 확인
                ST->>DB: settlement UNKNOWN → SUCCEEDED 또는 FAILED
            else 반복 조회로도 판별 불가
                ST->>DB: settlement UNKNOWN → REVIEW_REQUIRED. 이체 재발행 0회
            end
            DB-->>ST: commit
        end
        opt 관리자 대사가 필요한 경우
            Admin->>API: POST /api/admin/settlements/771/reconcile
            rect rgb(226, 240, 255)
                Note over API,DB: 관리자 확정 트랜잭션
                API->>DB: settlement REVIEW_REQUIRED → SUCCEEDED 또는 FAILED. AP-REC-001
                DB-->>API: commit
            end
        end
    end
    ST->>NS: 정산 결과 알림 저장 후 커밋 이후 SMS 발송
    Note over Buyer,NS: 판매자에게 인증 계좌가 없으면 settlement 은 REQUESTED 로 보류되고 계좌 인증 완료 즉시 내부 트리거가 이체한다
```

확정 사항

- 트랜잭션 경계는 여덟 개다. 계좌 생성·개시 마커, 검증 마커, 검증 결과, 확정, 이체 마커, 이체 결과, 복구 조회 마커, 대사 결과. 관리자 대사는 아홉 번째 트랜잭션이다. **이체와 조회는 모두 트랜잭션 밖**이며 결과 기록은 언제나 호출이 끝난 뒤의 별도 트랜잭션이다.
- `settlement`의 `provider_request_id`와 `institution_tx_id`는 확정 트랜잭션에서 배정되고(ERD §3.11 NOT NULL), 이체 마커는 그 값을 그대로 쓴다. 마커 3개 컬럼은 현재 유효한 시도를 가리키며 `FAILED` 재시도만 새 `PREPARED` 작업의 새 봉투 ID로 갱신한다. 조회의 새 봉투 ID는 이 컬럼을 덮어쓰지 않는다(ERD §3.12).
- 외부 호출 횟수: 1원 송금 1회, 코드 검증 1회, 정산 이체 1회, 유실 시 조회 전용 대사 n회, 이체 재발행 **0회**. 확정 트랜잭션 안의 외부 호출은 0회다.
- 상태 소유자: `order → CONFIRMED`는 구매자 또는 자동확정 스케줄러, `settlement (신규) → REQUESTED`는 그 확정 트랜잭션, `REQUESTED → SUCCEEDED|FAILED|UNKNOWN`은 정산 이체 서비스, `UNKNOWN → REVIEW_REQUIRED`와 플랫폼측 실패의 `FAILED → REQUESTED`는 정산·환불 복구 서비스, 상대 계좌측 실패의 `FAILED → REQUESTED`는 판매자, `REVIEW_REQUIRED → SUCCEEDED|FAILED`는 관리자다.

> SEQ-15는 환불의 두 원인이 서로 다른 종결 상태로 끝난다는 것과, 허위 연석 제재의 정확한 범위를 보인다. 판매자 취소는 `CANCELLED`, 구매자 분쟁 승소는 `REFUNDED`다. 요구사항: AP-ORDER-005, AP-ORDER-006, AP-ORDER-007, AP-ORDER-008, AP-MATCH-005, AP-NOTIFY-001.

### SEQ-15 판매자 취소·분쟁 승소와 계좌 환불
```mermaid
sequenceDiagram
%% SEQ-15 판매자 취소·분쟁 승소와 계좌 환불
    autonumber
    actor Seller as 판매자
    actor Buyer as 구매자
    actor Admin as 관리자
    participant API as GETIT API
    participant DB as MySQL
    participant RF as RefundTransferService
    participant FIN as SSAFY Financial API
    participant NS as NotificationService

    alt 브랜치 A — 판매자 취소. 종결은 CANCELLED
        Seller->>API: POST /api/orders/9107/cancel with version, reason + Idempotency-Key
        API->>DB: order.status 가 PAID 인지 확인. TICKET_SENT 이후는 409 ORDER_NOT_CANCELLABLE
        rect rgb(226, 240, 255)
            Note over API,DB: 취소 트랜잭션. 외부 호출 0회. AP-ORDER-005
            API->>DB: order PAID → REFUND_PENDING, version 1 증가
            API->>DB: INSERT refund status=REQUESTED, cause=SELLER_CANCEL, amount=payment.total_amount 배송비 포함 전액
            DB-->>API: commit
        end
        alt 구매자 인증 계좌 없음
            API->>NS: 계좌 연결 안내 알림 저장. awaitingBuyerAccount 는 true
            NS-->>Buyer: 환불 수취 계좌를 1원 인증으로 연결해 달라는 안내
            Buyer->>API: POST /api/linked-accounts 와 POST /api/linked-accounts/12/verify
            rect rgb(226, 240, 255)
                Note over API,DB: 인증 완료 커밋. 이 커밋 이후의 내부 트리거가 보류를 해소한다
                API->>DB: linked_account.verified_at=now
                API->>DB: 보류된 refund 에 linked_account_id 바인딩
                DB-->>API: commit
            end
            Note over API,RF: 계좌가 연결될 때까지 refund 는 REQUESTED 로 머문다. 이체를 시도하지 않으므로 실패 기록도 남지 않는다
        else 구매자 인증 계좌 있음
            rect rgb(226, 240, 255)
                Note over API,DB: 계좌 바인딩 트랜잭션
                API->>DB: refund.linked_account_id 즉시 바인딩
                DB-->>API: commit
            end
        end
        Note over API,RF: 두 경우 모두 linked_account_id 가 non-null 이 된 뒤에만 공통 이체 단계로 넘어간다
    else 브랜치 B — 관리자 분쟁 판정 BUYER_WON. 종결은 REFUNDED
        Buyer->>API: POST /api/orders/9107/disputes. 고정 사유 FALSE_ADJACENCY, 필수 설명, 이미지 증빙 최대 3장 각 5MB
        API->>DB: order PAID 또는 TICKET_SENT → DISPUTED. 자동확정과 정산을 중단한다
        Admin->>API: POST /api/admin/disputes/88/resolve with version, orderVersion, resolution=BUYER_WON, note
        Note over Admin,API: 좌석번호가 연속이 아니라는 사실만으로 허위 연석을 인정하지 않는다. 근거는 같은 회차·층·구역·열 표기와 증빙, 채팅 기록이다. AP-MATCH-005
        rect rgb(226, 240, 255)
            Note over API,DB: 판정 트랜잭션. 환불과 제재를 원자적으로 기록한다. 외부 호출 0회. AP-ORDER-006
            API->>DB: dispute OPEN → RESOLVED, resolution·resolved_by·resolved_at 기록
            API->>DB: order DISPUTED → REFUND_PENDING, version 1 증가
            API->>DB: INSERT refund status=REQUESTED, cause=DISPUTE_BUYER_WON, amount=order.total_amount 전액
            API->>DB: INSERT seller_violation type=FALSE_ADJACENCY, sequence_no=기존 확정 횟수 더하기 1, 근거 분쟁과 판정자 참조
            API->>DB: user.seller_status 갱신. 1회는 7일, 2회는 30일 TEMPORARILY_SUSPENDED 와 sell_suspended_until, 3회 이상은 PERMANENTLY_SUSPENDED 이고 sell_suspended_until 은 NULL
            API->>DB: 판매자의 AVAILABLE 매물 전부를 SUSPENDED_BY_POLICY 로 전환. 매칭에서 제외된다
            Note right of DB: 진행 중 주문과 이미 예약된 가격제안은 취소하지 않는다. PAYMENT_PENDING·RESERVED·SOLD 매물도 건드리지 않는다
            Note right of DB: 벌금·보증금·잔액 차감·추가 금전 공제는 없고 trust_score 도 직접 차감하지 않는다
            DB-->>API: commit
        end
        Note over Admin,DB: 임시 정지가 끝나면 정지 만료 스케줄러가 seller_status 를 ACTIVE 로 되돌리지만 매물은 자동 재활성화하지 않는다. 판매자가 직접 수동 재활성화하고 그 즉시 매칭이 재실행된다
        Note over Admin,DB: 사유가 FALSE_ADJACENCY 가 아닌 BUYER_WON 은 환불만 만들고 제재를 기록하지 않는다. SELLER_WON 은 order 를 CONFIRMED 로 바꾸고 전액 정산한다
    end

    Note over RF,FIN: 공통 이체 단계. 두 브랜치 모두 같은 절차를 쓴다
    alt refund.linked_account_id 가 아직 NULL
        RF->>RF: 이체 단계에 진입하지 않는다. refund 는 REQUESTED 로 보류되고 계좌 인증 완료 내부 트리거를 기다린다
    else 인증 계좌 바인딩 완료
    rect rgb(226, 240, 255)
        Note over RF,DB: durable 시작 마커. 내부 요청 ID, 원 호출 기관거래고유번호, 요청 시작 시각
        RF->>DB: INSERT financial_operation owner=REFUND type=ACCOUNT_TRANSFER parent=NULL status=PREPARED, provider_request_id, 새 20자리 기관거래고유번호
        RF->>DB: UPDATE status=STARTED, request_started_at=now
        DB-->>RF: commit
    end
    rect rgb(255, 244, 229)
        Note over RF,FIN: 외부 호출 구간 — DB 트랜잭션 밖. 계좌 이체 1회. 카드 거래 취소 0회
        RF->>FIN: updateDemandDepositAccountTransfer 플랫폼 정산 계좌에서 구매자 인증 계좌로 전액. summary 에 refund.provider_request_id 기록
        FIN-->>RF: REC 출금·입금 두 레그의 transactionUniqueNo
    end
    Note over RF,FIN: 명확한 실패 시 refund 는 FAILED 가 되고 주문은 REFUND_PENDING 에 머문다. 상대 계좌측 원인은 구매자의 계좌 수정이, 플랫폼측 원인인 A1014 잔액 부족과 A1016·A1017 한도 초과는 정산·환불 복구 서비스의 ix_refund_recovery 스캔과 백오프가 재시도를 촉발한다. 어느 쪽이든 새 PREPARED ACCOUNT_TRANSFER 이며 원 실패 작업은 재전송하지 않는다. API 6.2
    rect rgb(226, 240, 255)
        Note over RF,NS: 종결 트랜잭션. 원인에 따라 종결 상태가 갈린다. AP-ORDER-007
        RF->>DB: refund REQUESTED → SUCCEEDED
        RF->>DB: payment SUCCEEDED → CANCELLED. 결제가 상쇄되었다는 뜻이며 카드 거래 취소가 아니다
        alt cause 가 SELLER_CANCEL
            RF->>DB: order REFUND_PENDING → CANCELLED
        else cause 가 DISPUTE_BUYER_WON
            RF->>DB: order REFUND_PENDING → REFUNDED
        end
        RF->>NS: 환불 완료 알림을 구매자와 판매자에게 각 1건 저장
        DB-->>RF: commit
    end
    opt 이체 응답 유실. 서버 재시작 후에도 동일
        rect rgb(226, 240, 255)
            Note over RF,DB: 미확정 기록 트랜잭션
            RF->>DB: refund REQUESTED → UNKNOWN, 작업 STARTED → UNKNOWN. 두 번째 이체를 발행하지 않는다
            DB-->>RF: commit
        end
        rect rgb(226, 240, 255)
            Note over RF,DB: 자식 조회 작업 마커 트랜잭션. 외부 호출보다 먼저 커밋한다
            RF->>DB: INSERT financial_operation HISTORY_LOOKUP parent=ACCOUNT_TRANSFER, 새 기관거래고유번호, PREPARED → STARTED
            DB-->>RF: commit
        end
        rect rgb(255, 244, 229)
            Note over RF,FIN: 외부 호출 구간 — 조회 전용
            RF->>FIN: inquireTransactionHistoryList 플랫폼 계좌, 기간
            FIN-->>RF: summary 의 provider_request_id 로 원거래 판별
        end
        rect rgb(226, 240, 255)
            Note over RF,DB: 대사 결과 트랜잭션
            alt 판별 성공
                RF->>DB: refund UNKNOWN → SUCCEEDED 또는 FAILED
            else 계속 판별 불가
                RF->>DB: refund UNKNOWN → REVIEW_REQUIRED
            end
            DB-->>RF: commit
        end
        opt 관리자 대사가 필요한 경우
            Admin->>API: POST /api/admin/refunds/512/reconcile
            rect rgb(226, 240, 255)
                Note over API,DB: 관리자 확정 트랜잭션. 거래 내역 근거로 확정한다
                API->>DB: refund REVIEW_REQUIRED → SUCCEEDED 또는 FAILED
                DB-->>API: commit
            end
        end
    end
    end
```

확정 사항

- 트랜잭션 경계: 원인별 생성 트랜잭션 하나, 계좌 바인딩 또는 인증 완료 커밋, 이체 마커, 종결 트랜잭션. 유실 경로에는 미확정 기록, 조회 작업 마커, 대사 결과, 관리자 확정 트랜잭션이 더해진다. 이체와 조회만 트랜잭션 밖이다.
- `refund.linked_account_id`가 NULL인 동안에는 이체 단계에 **진입하지 않는다.** 브랜치 A의 계좌 미연결 케이스는 1원 인증이 끝나 계좌가 바인딩된 뒤에야 공통 이체 단계로 넘어간다.
- 외부 호출 횟수: 환불 이체 1회, **카드 거래 취소 0회**, 유실 시 조회 전용 대사 n회, 같은 작업의 이체 재발행 0회. 판정·취소 트랜잭션 안의 외부 호출은 0회다. 명확한 `FAILED` 재시도는 언제나 새 `PREPARED` 작업이며, 플랫폼측 실패는 정산·환불 복구 서비스가 자동으로 촉발한다.
- 상태 소유자: `order PAID → REFUND_PENDING`은 판매자, `DISPUTED → REFUND_PENDING`과 제재 기록은 관리자 판정 트랜잭션, `refund REQUESTED → SUCCEEDED`와 `payment SUCCEEDED → CANCELLED`, `order REFUND_PENDING → CANCELLED|REFUNDED`는 환불 이체 서비스다.
- 종결 상태의 분기는 `refund.cause` 하나로 결정된다. `SELLER_CANCEL`은 `CANCELLED`, `DISPUTE_BUYER_WON`은 `REFUNDED`이며 이체 성공 전에는 어느 쪽도 종결로 표시하지 않는다.

---

## 6. 요구사항 추적

| 요구사항 | 이를 보이는 시퀀스 |
|---|---|
| AP-REG-001 ~ AP-REG-003 | SEQ-01 |
| AP-REG-004 ~ AP-REG-007 | SEQ-05, SEQ-11 |
| AP-REG-008 | SEQ-01, SEQ-12, SEQ-14 |
| AP-MATCH-001 | SEQ-01, SEQ-02, SEQ-03 |
| AP-MATCH-002 | SEQ-02, SEQ-05 |
| AP-MATCH-003 | SEQ-01, SEQ-03 |
| AP-MATCH-004 ~ AP-MATCH-007 | SEQ-01, SEQ-02 |
| AP-MATCH-008 | SEQ-09, SEQ-10, SEQ-11 |
| AP-MATCH-009 | SEQ-03 |
| AP-PAY-001 | SEQ-01, SEQ-02, SEQ-04 |
| AP-PAY-002 | SEQ-04 |
| AP-PAY-003 | SEQ-04, SEQ-06, SEQ-07 |
| AP-PAY-004 | SEQ-05, SEQ-07 |
| AP-PAY-005, AP-PAY-006 | SEQ-06 |
| AP-PAY-007 | SEQ-07 |
| AP-PAY-008 | SEQ-08 |
| AP-PAY-009 | SEQ-09, SEQ-10 |
| AP-PAY-010 | SEQ-04, SEQ-06, SEQ-09 |
| AP-REC-001 | SEQ-07, SEQ-14, SEQ-15 |
| AP-REC-002 | SEQ-03, SEQ-08, SEQ-14 |
| AP-REC-003 | SEQ-11 |
| AP-NOTIFY-001 ~ AP-NOTIFY-003 | SEQ-13, SEQ-04, SEQ-05, SEQ-07 |
| AP-ORDER-001 | SEQ-04, SEQ-14 |
| AP-ORDER-002, AP-ORDER-003 | SEQ-14 |
| AP-ORDER-004 | SEQ-14 |
| AP-ORDER-005, AP-ORDER-006 | SEQ-15 |
| AP-ORDER-007 | SEQ-08, SEQ-15 |
| AP-ORDER-008 | SEQ-14, SEQ-15 |
| AP-TEST-001 | SEQ-09, SEQ-10 |
| AP-TEST-002 | SEQ-04, SEQ-05, SEQ-06, SEQ-07 |
| AP-TEST-003 | SEQ-08, SEQ-14 |
| AP-TEST-004 | SEQ-13 |
