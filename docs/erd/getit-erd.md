# GETIT ERD

> 파생 원본: `docs/superpowers/specs/2026-08-25-getit-design.md` (§§1–15, 특히 §10 테이블·§11 상태머신)
> 제공자 계약: `docs/integrations/ssafy-card-payment-contract.md` (VERDICT: PASS, 2026-08-26)
> 요구사항: `docs/requirements/automatic-purchase-requirements.md` (동결된 45개 `AP-*` ID)
> 작성일: 2026-08-26 · 상태: 동결(freeze). 이 문서의 엔터티·컬럼·제약 이름은 API 명세와 시퀀스 다이어그램이 참조하는 유일한 정본이다.

**이 문서는 GETIT 플랫폼 스키마 전체의 단일 정본이다.** 자동구매 영역이 가장 먼저 작성되어 그 부분이 문서의 뼈대를 이루지만, 계정·공연 카탈로그·매물·검색·채팅·주문 API 명세가 선언한 컬럼과 테이블도 여기에 합쳐 두며, 각 영역 문서는 이 문서를 참조할 뿐 자기 스키마를 따로 정의하지 않는다.

## 목차

- [0. 표기 규약](#0-표기-규약)
- [1. 엔터티 카탈로그](#1-엔터티-카탈로그)
- [2. ER 다이어그램](#2-er-다이어그램)
- [3. 컬럼 카탈로그](#3-컬럼-카탈로그)
- [4. 제약과 인덱스](#4-제약과-인덱스)
- [5. 상태 전이](#5-상태-전이)
- [6. 요구사항 추적](#6-요구사항-추적)

## 0. 표기 규약

- 식별자는 영문 `snake_case`, 설명은 한국어다.
- 기본키는 `BIGINT` auto-increment다. 예외는 외부 식별자와 멱등 식별자이며 `VARCHAR`/`CHAR`를 쓴다(`idempotency_record.id`).
- enum은 별도 DB 타입을 만들지 않고 `VARCHAR`로 저장하고 애플리케이션에서 검증한다. 값 집합은 요구사항 §3에 동결된 목록뿐이다.
- 시각은 모두 `DATETIME(6)`이며 정규화된 UTC를 저장한다. API는 ISO-8601 `+09:00`으로 변환해 노출하고 변환 기준은 `Asia/Seoul`이다.
- 금액은 음이 아닌 정수 KRW이며 `INT`다. 신뢰점수는 `DECIMAL(3,2)`(0.00–5.00)다.
- `order`와 `idempotency_record.key`는 MySQL 예약어이므로 **모든 SQL에서 백틱으로 감싼다**(`` `order` ``, `` `key` ``).
- API로 변경되는 리소스에는 정수 `version`을 둔다. 대상은 `listing`, `agent`, `payment_method`, `order`, `dispute`, 그리고 `user`(닉네임 변경, §3.1)다. 새 행은 `version = 0`으로 시작하고 성공한 변경마다 1 증가한다. `payment`·`settlement`·`refund`·`financial_operation`은 사용자가 직접 상태를 바꾸는 리소스가 아니라 서버·스케줄러가 결과를 기록하는 리소스이므로 `version`을 두지 않고, 이들을 만드는 명령은 `Idempotency-Key`로 보호한다.
- API 노출 열의 값은 `공개`(목록·상세 응답), `본인`(소유자 또는 거래 상대만), `ADMIN`(대사·분쟁 판정 엔드포인트만), `비노출`(어떤 사용자 응답에도 나가지 않음)이다.
- 다중 선택 조건은 JSON 배열이며 **SQL NULL을 쓰지 않는다**. `[]`는 제한 없음, 비어 있지 않은 배열은 그중 하나 일치다.

---

## 1. 엔터티 카탈로그

| 엔터티 | 책임 | 소유·기록 주체 | 자동구매에서의 경계 |
|---|---|---|---|
| `user` | 회원, 판매자 신뢰점수, 판매 제재 상태 | 회원 본인(프로필), 제재 서비스(`seller_status`) | `seller_status`·`sell_suspended_until`이 매칭 후보와 매물 활성화를 제한한다 |
| `performance` | KOPIS에서 주 1회 적재한 공연 마스터 | KOPIS 적재 배치 | 에이전트 조건의 최상위 축(`agent.performance_id`) |
| `performance_session` | 공연 회차(날짜·시간) | 판매자가 없으면 생성, 있으면 재사용 | 회차 조건과 자동확정 기준 시각(`starts_at + 24h`)의 원본 |
| `linked_account` | 1원 인증을 마친 입금 계좌 | 계좌 소유자(판매자·구매자) | 정산 수취 계좌이자 환불 수취 계좌. `verified_at`이 NULL이면 이체 대상이 아니다 |
| `payment_method` | 금융망 정기결제 등록 식별자와 마스킹 카드 정보 | 구매자 | 자동구매 승인의 유일한 결제 수단. 카드번호 전체와 CVC는 저장하지 않는다 |
| `listing` | 판매 매물과 좌석·거래방식·가격 스냅샷의 원본 | 판매자 | 매칭의 대상이며 행 잠금으로 이중 판매를 막는 동시성 경계 |
| `listing_dutch` | 더치옥션 파라미터 | 판매자 | 단가는 저장하지 않고 체결 시각에 계산해 `payment`·`order`에 스냅샷한다 |
| `agent` | 자동구매 조건 한 줄(스레드·큐 없음) | 구매자 | 조건, 우선순위(`created_at`), 종결 상태를 모두 보관하는 자동구매의 주체 |
| `payment` | 카드 승인 1회의 요청·결과와 금액 스냅샷 | 매칭 서비스·결제 서비스 | 외부 승인 at-most-once 계약의 durable 마커를 담는다 |
| `order` | 체결된 주문과 에스크로 상태머신 | 결제 결과 서비스, 이후 구매자·판매자·관리자 | 자동화 경계의 종점. 이후 인수·구매확정은 사람이 한다 |
| `settlement` | 판매자 인증 계좌로의 정산 이체 | 구매확정·자동확정 트랜잭션, 정산 복구 서비스 | 주문과 1:1. 플랫폼 정산 계좌에서 나가는 계좌 이체다 |
| `refund` | 구매자 인증 계좌로의 환불 이체 | 판매자 취소·관리자 판정·승인 보상 복구 | `payment`와 1:1. **카드 거래 취소는 어떤 경로에서도 사용하지 않는다** |
| `financial_operation` | 모든 제공자 변경 호출의 durable 마커와 이력 | 금융망 연동 서비스 | 원 mutation은 `PREPARED`에서만, 이후에는 `parent_operation_id` 자식 작업만 발행한다 |
| `notification` | 웹 알림 원본 | 알림 서비스 | 트랜잭션 안에서 저장하고 SMS는 커밋 이후에 발송한다 |
| `price_offer` | 가격제안과 10분 예약 | 구매자·판매자 | **공유 경계.** 자동구매는 `listing.status = RESERVED`와 예약 만료 트리거만 소비한다. 제안 횟수·상태 규칙 전체는 설계 §13이 원본이다 |
| `dispute` | 분쟁 접수와 관리자 판정 | 구매자, 관리자 | **공유 경계.** 자동구매는 `DISPUTED` 진입과 `BUYER_WON`/`SELLER_WON` 결과만 소비한다. 절차 전체는 설계 §11.3이 원본이다 |
| `dispute_evidence` | 분쟁 증빙 파일 메타데이터 | 구매자 | **공유 경계.** 파일은 앱 서버 로컬 디스크, DB에는 경로·원본명·MIME·크기만 남는다 |
| `seller_violation` | 확정된 허위 연석 위반 이력 | 관리자 판정 트랜잭션 | 누적 횟수(`sequence_no`)가 `user.seller_status` 제재 단계를 결정한다 |
| `idempotency_record` | HTTP 멱등키 범위와 재생용 원 응답 | API 필터 | 금융 변경 API의 재요청을 원 응답 재생 또는 409로 확정한다 |
| `phone_verification` | 휴대전화 인증 코드 해시·만료·시도 횟수 | 계정 서비스 | `account-api.md` §1.7이 선언. 자동구매는 `user.phone_number`의 인증 여부만 소비한다 |
| `performance_sync_run` | KOPIS 주간 적재 실행 1회의 통계와 실패 목록 | 적재 배치 | `performance-catalog-api.md` §1.3이 선언. 자동구매 경로에서 읽지 않는다 |
| `chat_room` | 매물 × 구매자 하나의 대화방 | 구매자·판매자 | 공유 계약 §3이 선언. `price_offer.room_id`가 논리 참조하고 주문 생성 트랜잭션이 `order_id`를 채운다 |
| `chat_message` | 방 안의 텍스트·이미지 메시지 1건 | 발신 참여자 | 공유 계약 §3이 선언. 수정·삭제가 없어 `version`·`updated_at`이 없다 |
| `chat_message_image` | 이미지 메시지의 파일 메타데이터 | 발신 참여자 | 공유 계약 §3이 선언. 파일은 앱 서버 로컬 디스크, DB에는 경로·원본명·MIME·크기만 남는다 |
| `review` | 구매확정 주문에 대한 구매자의 판매자 평가 1건 | 구매자 | 공유 계약 §3이 선언. `user.trust_score`가 이 테이블의 평균 캐시다 |

위 표의 마지막 일곱 엔터티(`phone_verification`, `performance_sync_run`, `chat_room`, `chat_message`, `chat_message_image`, `review`)는 **자동구매 흐름 밖**이며 각각 계정·공연 카탈로그·채팅·리뷰 영역이 소유한다. 자동구매는 이 중 `price_offer.room_id`(논리 참조)와 `user.trust_score`(리뷰 평균의 캐시)로만 접한다. 스키마 정본을 한 곳에 두기 위해 카탈로그·다이어그램·컬럼 카탈로그에 함께 싣는다.

`financial_operation`은 `owner_type`·`owner_id`로 다섯 소유 엔터티(`payment_method`, `linked_account`, `payment`, `settlement`, `refund`)를 가리키는 다형 참조이므로 DB FK를 두지 않는다. 정합성은 애플리케이션이 `owner_type`별 저장소를 통해 보장한다.

---

## 2. ER 다이어그램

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
  PERFORMANCE ||--o{ AGENT : targets
  PERFORMANCE_SESSION ||--o{ AGENT : narrows
  USER ||--o{ SETTLEMENT : earns
  PAYMENT ||--o| REFUND : offsets
  LINKED_ACCOUNT ||--o{ REFUND : reimburses
  LISTING ||--o{ PRICE_OFFER : negotiates
  USER ||--o{ PRICE_OFFER : offers
  ORDER ||--o{ DISPUTE : raises
  USER ||--o{ DISPUTE : resolves
  DISPUTE ||--o{ DISPUTE_EVIDENCE : proves
  DISPUTE ||--o| SELLER_VIOLATION : sanctions
  USER ||--o{ SELLER_VIOLATION : accumulates
  USER ||--o{ IDEMPOTENCY_RECORD : scopes
  IDEMPOTENCY_RECORD ||--o{ PAYMENT : guards
  FINANCIAL_OPERATION ||--o{ FINANCIAL_OPERATION : parents
  USER ||--o{ PHONE_VERIFICATION : requests
  LISTING ||--o{ CHAT_ROOM : hosts
  USER ||--o{ CHAT_ROOM : chats
  ORDER ||--o| CHAT_ROOM : binds
  CHAT_ROOM ||--o{ CHAT_MESSAGE : carries
  USER ||--o{ CHAT_MESSAGE : sends
  CHAT_MESSAGE ||--o{ CHAT_MESSAGE_IMAGE : attaches
  ORDER ||--o| REVIEW : rates
  USER ||--o{ REVIEW : writes

  USER {
    bigint id PK
    varchar email UK
    varchar password_hash
    varchar nickname UK
    varchar phone_number "NULL 허용"
    datetime phone_verified_at
    decimal trust_score "리뷰 없으면 NULL"
    varchar seller_status "ACTIVE|TEMPORARILY_SUSPENDED|PERMANENTLY_SUSPENDED"
    datetime sell_suspended_until "임시 정지만"
    int version
    datetime created_at
    datetime updated_at
  }

  PERFORMANCE {
    bigint id PK
    varchar kopis_id UK
    varchar title
    varchar genre
    varchar venue_name
    varchar poster_url
    date starts_on
    date ends_on
    json seat_grade_prices "pcseguidance 파싱 결과"
    boolean seat_grade_parsed "파싱 성공 여부"
    datetime last_synced_at
    datetime created_at
    datetime updated_at
  }

  PERFORMANCE_SESSION {
    bigint id PK
    bigint performance_id FK
    datetime starts_at
    datetime created_at
  }

  LINKED_ACCOUNT {
    bigint id PK
    bigint user_id FK
    varchar bank_code
    varchar account_no
    varchar holder_name
    datetime verified_at "NULL이면 이체 대상 아님"
    datetime created_at
    datetime updated_at
  }

  PAYMENT_METHOD {
    bigint id PK
    bigint user_id FK
    varchar subscription_id UK
    varchar subscription_service_name UK
    varchar subscription_service_id
    varchar issuer_code
    varchar masked_number
    varchar alias
    varchar status "ACTIVE|REVOKED"
    datetime revocation_requested_at
    int version
    datetime created_at
    datetime updated_at
  }

  LISTING {
    bigint id PK
    bigint seller_id FK
    bigint session_id FK
    varchar type "NORMAL|DUTCH"
    int quantity
    varchar seat_type "RESERVED|STANDING"
    varchar seat_grade
    int floor
    varchar zone
    varchar row_no
    json entry_no "STANDING 입장번호 배열"
    json seat_numbers "RESERVED 좌석번호 배열"
    boolean seller_attested_adjacent
    json delivery "PIN|ONSITE|SHIPPING|OTHER"
    int price "NORMAL만"
    int face_value
    boolean negotiable
    varchar description
    varchar status "AVAILABLE|RESERVED|PAYMENT_PENDING|SUSPENDED_BY_POLICY|SOLD"
    bigint reserved_buyer_id FK
    datetime reserved_until
    datetime deleted_at "소프트 삭제(비활성)"
    int version
    datetime created_at
    datetime updated_at
  }

  LISTING_DUTCH {
    bigint listing_id PK,FK
    int start_price
    int floor_price
    int step_amount
    int step_interval_min
    datetime started_at
  }

  AGENT {
    bigint id PK
    bigint user_id FK
    bigint payment_method_id FK
    bigint performance_id FK
    bigint session_id FK
    int max_unit_price
    int quantity
    varchar seat_type
    json seat_grades
    json floors
    int max_front_number
    boolean adjacent_only
    json delivery_methods
    decimal min_seller_trust_score
    datetime expires_at
    varchar status "ACTIVE|PAYMENT_PENDING|DONE|PAYMENT_FAILED|PAYMENT_METHOD_INVALID|CANCELLED|EXPIRED"
    int version
    datetime created_at
    datetime updated_at
  }

  PAYMENT {
    bigint id PK
    bigint listing_id FK
    bigint agent_id FK,UK
    bigint buyer_id FK
    bigint payment_method_id FK
    int unit_price
    int quantity
    int shipping_fee
    int total_amount
    varchar institution_tx_id UK
    char idempotency_key "논리 참조"
    char request_fingerprint
    varchar status "REQUESTED|UNKNOWN|SUCCEEDED|FAILED|REVIEW_REQUIRED|CANCELLED"
    datetime unknown_since
    char provider_request_id UK
    varchar provider_transaction_id
    datetime provider_request_started_at
    date provider_pay_date
    int history_count_snapshot
    datetime created_at
    datetime updated_at
  }

  ORDER {
    bigint id PK
    bigint payment_id FK,UK
    bigint listing_id FK,UK
    bigint buyer_id FK
    bigint agent_id FK,UK
    int price
    int quantity
    int shipping_fee
    int total_amount
    varchar delivery_method "PIN|ONSITE|SHIPPING|OTHER"
    varchar status "PAID|TICKET_SENT|CONFIRMED|REFUND_PENDING|CANCELLED|DISPUTED|REFUNDED"
    int version
    datetime created_at
    datetime updated_at
  }

  SETTLEMENT {
    bigint id PK
    bigint order_id FK,UK
    bigint seller_id FK
    bigint linked_account_id FK
    int amount
    char provider_request_id UK
    varchar institution_tx_id UK
    varchar provider_transaction_id
    datetime provider_request_started_at
    varchar status "REQUESTED|UNKNOWN|SUCCEEDED|FAILED|REVIEW_REQUIRED"
    datetime created_at
    datetime updated_at
  }

  REFUND {
    bigint id PK
    bigint order_id FK,UK
    bigint payment_id FK,UK
    bigint linked_account_id FK
    int amount
    varchar cause "SELLER_CANCEL|DISPUTE_BUYER_WON|APPROVAL_COMPENSATION"
    char provider_request_id UK
    varchar institution_tx_id UK
    varchar provider_transaction_id
    datetime provider_request_started_at
    varchar status "REQUESTED|UNKNOWN|SUCCEEDED|FAILED|REVIEW_REQUIRED"
    datetime created_at
    datetime updated_at
  }

  FINANCIAL_OPERATION {
    bigint id PK
    varchar owner_type "PAYMENT_METHOD|LINKED_ACCOUNT|PAYMENT|SETTLEMENT|REFUND"
    bigint owner_id
    varchar operation_type "SUBSCRIPTION_REGISTER|SUBSCRIPTION_UPDATE|SUBSCRIPTION_CANCEL|ACCOUNT_AUTH_OPEN|ACCOUNT_AUTH_CHECK|CARD_AUTHORIZE|ACCOUNT_TRANSFER|HISTORY_LOOKUP"
    bigint parent_operation_id FK
    char provider_request_id UK
    varchar institution_tx_id UK
    varchar provider_transaction_id
    datetime request_started_at
    varchar status "PREPARED|STARTED|UNKNOWN|SUCCEEDED|FAILED|REVIEW_REQUIRED"
    datetime created_at
    datetime updated_at
  }

  NOTIFICATION {
    bigint id PK
    bigint user_id FK
    varchar type
    bigint ref_id
    varchar title
    varchar body
    datetime read_at
    datetime created_at
  }

  PRICE_OFFER {
    bigint id PK
    bigint listing_id FK
    bigint room_id "chat_room 논리 참조"
    bigint buyer_id FK
    int offered_price
    varchar status "PENDING|ACCEPTED|PAID|REJECTED|WITHDRAWN|EXPIRED"
    datetime expires_at
    datetime created_at
    datetime updated_at
  }

  DISPUTE {
    bigint id PK
    bigint order_id FK
    varchar reason "TICKET_NOT_DELIVERED|TICKET_INFO_MISMATCH|FALSE_ADJACENCY|UNUSABLE_OR_DUPLICATE_TICKET|FALSE_FACE_VALUE|OTHER"
    varchar description
    varchar status "OPEN|RESOLVED"
    varchar resolution "BUYER_WON|SELLER_WON"
    bigint resolved_by FK
    datetime resolved_at
    int version
    datetime created_at
    datetime updated_at
  }

  DISPUTE_EVIDENCE {
    bigint id PK
    bigint dispute_id FK
    varchar file_path
    varchar original_name
    varchar mime_type
    int size
  }

  SELLER_VIOLATION {
    bigint id PK
    bigint seller_id FK
    bigint dispute_id FK,UK
    varchar type "FALSE_ADJACENCY"
    int sequence_no
    datetime suspended_until "영구 정지는 NULL"
    datetime created_at
  }

  IDEMPOTENCY_RECORD {
    char id PK
    bigint owner_user_id FK
    varchar operation
    varchar resource_type
    bigint resource_id
    varchar resource_scope_key
    varchar method
    varchar route_template
    varchar key
    char request_fingerprint
    int response_status
    json response_headers
    json response_body
    datetime created_at
  }

  PHONE_VERIFICATION {
    bigint id PK
    bigint user_id FK
    varchar phone_number
    varchar code_hash
    datetime expires_at
    int attempt_count
    datetime consumed_at
    datetime created_at
  }

  PERFORMANCE_SYNC_RUN {
    bigint id PK
    datetime started_at
    datetime finished_at
    int attempted_count
    int created_count
    int updated_count
    int skipped_count
    boolean budget_exhausted
    json failures
    datetime created_at
  }

  CHAT_ROOM {
    bigint id PK
    bigint listing_id FK
    bigint buyer_id FK
    bigint order_id FK
    bigint seller_last_read_message_id
    bigint buyer_last_read_message_id
    boolean read_only
    datetime created_at
    datetime updated_at
  }

  CHAT_MESSAGE {
    bigint id PK
    bigint room_id FK
    bigint sender_id FK
    varchar type "TEXT|IMAGE"
    varchar text
    datetime created_at
  }

  CHAT_MESSAGE_IMAGE {
    bigint id PK
    bigint message_id FK
    varchar file_path
    varchar original_name
    varchar mime_type
    int size
    datetime created_at
  }

  REVIEW {
    bigint id PK
    bigint order_id FK,UK
    bigint reviewer_id FK
    bigint seller_id FK
    int score
    varchar comment
    datetime created_at
  }
```

다이어그램의 타입은 도형 제약 때문에 길이를 생략한 요약이다. **정확한 타입·길이·NULL 여부는 §3의 컬럼 카탈로그가 정본이다.** `FINANCIAL_OPERATION`이 소유 엔터티로 향하는 다형 참조는 FK가 없어 다이어그램에 선으로 표현하지 않는다(§1 마지막 문단). 반면 `IDEMPOTENCY_RECORD ||--o{ PAYMENT`는 **FK 없는 논리 참조를 표기용으로 남긴 관계선**이다(`payment.idempotency_key` → `idempotency_record.id`, §4.4). 두 경우의 차이는 표기 규칙 하나다. 대상이 한 엔터티로 고정된 논리 참조는 선으로 그리고, 소유 타입이 런타임에 갈리는 다형 참조는 그리지 않는다.

---

## 3. 컬럼 카탈로그

### 3.1 `user`

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 공개 | 회원 식별자 |
| `email` | `VARCHAR(120)` | NOT NULL | — | `ux_user_email` | 본인 | 로그인 식별자. 계정마다 유일하다(`ACC-AUTH-001`·`ACC-AUTH-003`) |
| `password_hash` | `VARCHAR(100)` | NOT NULL | — | — | 비노출 | 솔트를 포함한 단방향 해시. 원문과 해시 모두 어떤 응답에도 나가지 않는다(`ACC-AUTH-002`) |
| `nickname` | `VARCHAR(30)` | NOT NULL | — | `ux_user_nickname` | 공개 | 표시 이름 |
| `phone_number` | `VARCHAR(20)` | NULL | — | — | 본인 | 휴대전화번호. SMS 보조 알림 수신처(AP-NOTIFY-001). **가입 시 인증을 요구하지 않으므로 NULL을 허용한다**(`ACC-AUTH-001`) |
| `phone_verified_at` | `DATETIME(6)` | NULL | — | `ux_user_phone_verified (phone_number)`는 이 값이 non-null인 행에만 적용되는 **애플리케이션 유일성** | 본인 | 휴대전화 인증 성공 시각. 인증된 번호는 계정 하나에만 속한다(`ACC-PHONE-001`·`ACC-PHONE-003`) |
| `trust_score` | `DECIMAL(3,2)` | NULL, DEFAULT NULL | — | — | 공개 | 리뷰 평균의 캐시(0.00–5.00). **리뷰가 하나도 없으면 NULL이다** — 0.00으로 초기화하면 신규 판매자가 최저 평점으로 보이고 `min_seller_trust_score` 비교가 오염된다(`ACC-PROF-001`·`ACC-REV-006`). `min_seller_trust_score`를 요구한 에이전트는 NULL 판매자를 불일치로 본다. 제재로 직접 차감하지 않는다(AP-ORDER-006) |
| `seller_status` | `VARCHAR(30)` | NOT NULL, DEFAULT `'ACTIVE'` | — | — | 공개 | `ACTIVE`·`TEMPORARILY_SUSPENDED`·`PERMANENTLY_SUSPENDED` |
| `sell_suspended_until` | `DATETIME(6)` | NULL | — | `ix_user_suspension (seller_status, sell_suspended_until)` | 본인 | 임시 정지의 종료 시각. 영구 정지와 정상 상태는 NULL |
| `version` | `INT` | NOT NULL, DEFAULT 0 | — | — | 본인 | 변경 동시성 토큰. 닉네임 변경이 사용자 변경 경로가 되면서 필요해졌다(`ACC-PROF-002`). `seller_status`·`sell_suspended_until`을 바꾸는 제재 판정·만료 스케줄러는 이 토큰을 요구하지도 증가시키지도 않는다 |
| `created_at` | `DATETIME(6)` | NOT NULL | — | — | 비노출 | 가입 시각 |
| `updated_at` | `DATETIME(6)` | NOT NULL | — | — | 비노출 | 갱신 시각 |

로그인 자격증명(`email`·`password_hash`)은 계정 영역이 소유하며 `account-api.md` §1.7이 근거다. `user`에 `version`을 둔 것도 같은 문서의 선언이며, 자동구매 경로는 이 토큰을 읽지도 쓰지도 않는다(`seller_status`는 관리자 판정 트랜잭션과 정지 만료 스케줄러만 바꾼다).

### 3.2 `performance`

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 공개 | 공연 식별자 |
| `kopis_id` | `VARCHAR(32)` | NOT NULL | — | `ux_performance_kopis` | 비노출 | KOPIS 공연 ID(예: `PF251017`). 주 1회 적재의 멱등 키 |
| `title` | `VARCHAR(255)` | NOT NULL | — | `ix_performance_title (title)` | 공개 | 공연명 |
| `genre` | `VARCHAR(50)` | NULL | — | — | 공개 | 장르 |
| `venue_name` | `VARCHAR(255)` | NULL | — | — | 공개 | 공연장명 |
| `poster_url` | `VARCHAR(512)` | NULL | — | — | 공개 | 포스터 URL |
| `starts_on` | `DATE` | NOT NULL | — | — | 공개 | 공연 시작일 |
| `ends_on` | `DATE` | NOT NULL | — | — | 공개 | 공연 종료일 |
| `seat_grade_parsed` | `BOOLEAN` | NOT NULL, DEFAULT FALSE | — | — | 공개 | `pcseguidance` 파싱 성공 여부. TRUE면 `seat_grade_prices`에 쌍이 1개 이상, FALSE면 정확히 `{}`이며 두 값은 항상 같은 트랜잭션에서 함께 갱신한다. 적재가 안 된 공연과 적재는 됐으나 파싱에 실패한 공연을 구분하기 위한 명시적 불리언이다(`PERF-PRICE-003`) |
| `seat_grade_prices` | `JSON` | NOT NULL, DEFAULT (`'{}'`) | — | — | 공개 | `pcseguidance` 파싱 결과인 `{등급: 장당 정가}` 맵. 매물 등록 시 `face_value` 자동 입력에 쓰고 파싱 실패면 `{}`로 두어 판매자 직접 입력을 받는다(설계 §4) |
| `last_synced_at` | `DATETIME(6)` | NULL | — | — | 비노출 | 마지막 KOPIS 적재 시각 |
| `created_at` | `DATETIME(6)` | NOT NULL | — | — | 비노출 | 생성 시각 |
| `updated_at` | `DATETIME(6)` | NOT NULL | — | — | 비노출 | 갱신 시각 |

### 3.3 `performance_session`

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 공개 | 회차 식별자 |
| `performance_id` | `BIGINT` | NOT NULL | FK → `performance.id` | `ux_session_performance_starts` | 공개 | 소속 공연 |
| `starts_at` | `DATETIME(6)` | NOT NULL | — | `ux_session_performance_starts (performance_id, starts_at)` | 공개 | 회차 시작 시각. 판매자가 입력하며 같은 값이 있으면 재사용한다. 자동확정 기준(`starts_at + 24h`)과 에이전트 만료 상한(공연 마지막 회차)의 원본 |
| `created_at` | `DATETIME(6)` | NOT NULL | — | — | 비노출 | 생성 시각 |

### 3.4 `linked_account`

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 본인 | 계좌 식별자 |
| `user_id` | `BIGINT` | NOT NULL | FK → `user.id` | `ux_linked_account_user_no` | 본인 | 계좌 소유자(판매자 정산 또는 구매자 환불 수취) |
| `bank_code` | `VARCHAR(3)` | NOT NULL | — | — | 본인 | 금융망 은행 코드. 길이 3은 제공자 예시값(`001` 등)에 기반한 **GETIT 가정**이며 계약 문서가 명시한 값이 아니다 |
| `account_no` | `VARCHAR(16)` | NOT NULL | — | `ux_linked_account_user_no (user_id, account_no)` | 본인(마스킹) | 계좌번호. 길이 16은 제공자 예시 계좌번호에 기반한 **GETIT 가정**이며 계약 문서에 고정 길이 명시가 없다. 실제 응답 길이가 다르면 구현 전에 이 값만 조정한다 |
| `holder_name` | `VARCHAR(60)` | NOT NULL | — | — | 본인 | 예금주명 |
| `verified_at` | `DATETIME(6)` | NULL | — | `ix_linked_account_verified (user_id, verified_at)` | 본인 | 1원 인증(`openAccountAuth` → `checkAuthCode`) 완료 시각. **NULL이면 정산·환불 이체 대상이 아니다** |
| `created_at` | `DATETIME(6)` | NOT NULL | — | — | 비노출 | 생성 시각 |
| `updated_at` | `DATETIME(6)` | NOT NULL | — | — | 비노출 | 갱신 시각 |

1원 인증의 `authText`는 서비스 상수이고 `authCode`는 사용자 입력값이므로 저장하지 않는다. 인증 호출의 durable 마커는 `financial_operation(owner_type = LINKED_ACCOUNT, operation_type = ACCOUNT_AUTH_OPEN | ACCOUNT_AUTH_CHECK)`에 남는다. 계좌는 인증 후 값이 바뀌지 않고 연결·해지만 있으므로 `version`을 두지 않는다.

### 3.5 `payment_method`

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 본인 | 결제수단 식별자 |
| `user_id` | `BIGINT` | NOT NULL | FK → `user.id` | `ix_payment_method_user (user_id, status)` | 본인 | 소유 구매자 |
| `subscription_id` | `VARCHAR(32)` | NULL | — | `ux_payment_method_subscription` | **비노출** | 금융망 정기결제 식별자(`REC.subscriptionId`, 관측값 20자 `SUB`+17자리). 등록 마커 커밋 시점에는 NULL이고 등록 성공 시 기록한다. 내부 정기결제 식별자는 어떤 사용자 응답에도 나가지 않는다 |
| `subscription_service_name` | `VARCHAR(100)` | NOT NULL | — | `ux_payment_method_service_name` | 비노출 | 결제수단마다 고유하게 발급하는 정기결제 서비스명. 등록 응답 유실 시 `inquireSubscriptionService`·`inquireSubscriptionList` 목록 조회로 `subscription_service_id`와 `subscription_id`를 복구하는 상관 키(AP-REG-008) |
| `subscription_service_id` | `VARCHAR(32)` | NULL | — | — | **비노출** | `createSubscriptionService` 응답 `REC.serviceId`. 등록은 서비스 생성 + 구독 등록 두 호출의 복합 작업이며 이 값이 1단계 결과다. `subscriptionPayment`의 `serviceId` 인자이자 유실 복구 시 목록 조회의 조회 결과다. 순수 내부 값이며 어떤 사용자 응답에도 나가지 않는다 |
| `issuer_code` | `VARCHAR(20)` | NOT NULL | — | — | 본인 | 카드사 코드 |
| `masked_number` | `VARCHAR(16)` | NOT NULL | — | — | 본인 | 마스킹 카드번호(예: `100576******8098`). 전체 카드번호와 CVC는 저장하지 않는다 |
| `alias` | `VARCHAR(30)` | NOT NULL | — | — | 본인 | 사용자 지정 별칭 |
| `status` | `VARCHAR(30)` | NOT NULL, DEFAULT `'ACTIVE'` | — | — | 본인 | `ACTIVE`·`REVOKED` |
| `revocation_requested_at` | `DATETIME(6)` | NULL | — | `ix_payment_method_revocation (revocation_requested_at)` | 본인 | 해지 요청 시각. `PAYMENT_PENDING` 에이전트 때문에 해지를 지연할 때 기록하며, 이 값이 남아 있어 서버 재시작 후에도 지연 해지가 이어진다(AP-REG-008) |
| `version` | `INT` | NOT NULL, DEFAULT 0 | — | — | 본인 | 변경 동시성 토큰 |
| `created_at` | `DATETIME(6)` | NOT NULL | — | — | 본인 | 등록 시각 |
| `updated_at` | `DATETIME(6)` | NOT NULL | — | — | 비노출 | 갱신 시각 |

**선택 가능 불변식**: 에이전트가 참조할 수 있는 결제수단은 `status = 'ACTIVE' AND subscription_id IS NOT NULL AND revocation_requested_at IS NULL`뿐이다. 마지막 항은 지연 해지(`revocation = DEFERRED`) 중인 결제수단을 새 에이전트가 고르지 못하게 한다(API §2.1, 요구사항 §11.2와 동일한 조건). 등록 마커(`SUBSCRIPTION_REGISTER`)를 커밋하려면 `financial_operation.owner_id`가 가리킬 행이 먼저 있어야 하므로 `payment_method` 행은 `subscription_id`가 NULL인 상태로 먼저 생성되고, 등록이 확정되면 식별자가 채워진다. 등록이 명확히 실패하면 같은 행을 `REVOKED`로 남겨 감사 흔적을 유지한다. 요구사항 §3의 상태 집합에 없는 중간 상태를 새로 만들지 않기 위한 선택이다. 그 결과 `status = 'ACTIVE' AND subscription_id IS NULL`인 **등록 확정 전 창구간**이 존재하며, 그 구간의 결제수단은 선택 불가다(§5.7).

### 3.6 `listing`

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 공개 | 매물 식별자 |
| `seller_id` | `BIGINT` | NOT NULL | FK → `user.id` | `ix_listing_seller (seller_id, status)` | 공개 | 판매자 |
| `session_id` | `BIGINT` | NOT NULL | FK → `performance_session.id` | `ix_listing_match (session_id, status, quantity)` | 공개 | 회차. 공연 축은 회차를 통해 결정된다 |
| `type` | `VARCHAR(20)` | NOT NULL | — | — | 공개 | `NORMAL`·`DUTCH` |
| `quantity` | `INT` | NOT NULL | — | `ix_listing_match` | 공개 | 매수. 부분 구매가 없으므로 매칭에서 정확히 일치해야 한다(AP-MATCH-007) |
| `seat_type` | `VARCHAR(20)` | NOT NULL | — | — | 공개 | `RESERVED`·`STANDING` |
| `seat_grade` | `VARCHAR(30)` | NOT NULL | — | — | 공개 | 좌석등급 |
| `floor` | `INT` | NULL | — | — | 공개 | 층. `RESERVED`는 필수, `STANDING`은 NULL. 판매자 값이 NULL이면 층 조건을 요구한 에이전트와 불일치다(AP-MATCH-006) |
| `zone` | `VARCHAR(30)` | NULL | — | — | 공개 | 구역. 공연장에 구역 체계가 있을 때만 입력하며 에이전트 조건에는 없다 |
| `row_no` | `VARCHAR(20)` | NULL | — | — | 공개 | 열. `RESERVED` 필수, `STANDING` NULL. 공연장 표기가 숫자가 아닐 수 있어 문자열이다 |
| `entry_no` | `JSON` | NULL | — | — | 공개 | `STANDING` 입장번호 배열(길이 = `quantity`). `RESERVED`는 NULL |
| `seat_numbers` | `JSON` | NULL | — | — | 공개 | `RESERVED` 좌석번호 배열(길이 = `quantity`, 중복 금지). `STANDING`은 NULL |
| `seller_attested_adjacent` | `BOOLEAN` | NOT NULL, DEFAULT FALSE | — | — | 공개 | 판매자의 실제 연석 보증. `RESERVED` 2매 이상에만 TRUE가 될 수 있다 |
| `delivery` | `JSON` | NOT NULL | — | — | 공개 | 판매자 허용 거래방식 배열(최소 1개). 값은 `PIN`·`ONSITE`·`SHIPPING`·`OTHER` |
| `price` | `INT` | NULL | — | — | 공개 | 일반매물 장당 공개가. `DUTCH`는 NULL이고 단가를 항상 계산한다 |
| `face_value` | `INT` | NOT NULL | — | — | 공개 | 장당 정가. 등록 시 `price <= face_value` 검증의 기준이며 등록 당시 값을 보존한다 |
| `negotiable` | `BOOLEAN` | NOT NULL, DEFAULT FALSE | — | — | 공개 | 가격제안 가능 여부(`NORMAL`만 TRUE 가능) |
| `description` | `VARCHAR(1000)` | NULL | — | — | 공개 | 판매자 설명 |
| `status` | `VARCHAR(30)` | NOT NULL, DEFAULT `'AVAILABLE'` | — | `ix_listing_recovery`, `ix_listing_match` | 공개 | `AVAILABLE`·`RESERVED`·`PAYMENT_PENDING`·`SUSPENDED_BY_POLICY`·`SOLD` |
| `reserved_buyer_id` | `BIGINT` | NULL | FK → `user.id` | — | 본인 | 가격제안 수락으로 10분 예약된 구매자 |
| `reserved_until` | `DATETIME(6)` | NULL | — | `ix_listing_reservation (status, reserved_until)` | 본인 | 예약 만료 시각. 만료 스케줄러가 `AVAILABLE`로 복귀시키고 매칭을 재실행한다 |
| `deleted_at` | `DATETIME(6)` | NULL, DEFAULT NULL | — | `ix_listing_match`, `ix_listing_recovery` | 공개 | **소프트 삭제(비활성) 시각.** 판매자의 `DELETE /api/listings/{listingId}`와 회차 경과 비활성 스케줄러가 이 컬럼에 시각을 쓴다. `listing.status`는 비활성 직전 값 그대로 남는다 — `SUSPENDED_BY_POLICY`는 "정책 위반으로 정지됨"을 뜻하므로 판매자가 스스로 내린 매물과 회차가 지난 매물에 쓰지 않는다(`LIST-STATE-003`·`LIST-STATE-008`). **모든 읽기 경로가 `deleted_at IS NULL`을 함께 확인한다** — 검색 결과와 옵션 집계(`SRCH-FLT-006`), 매물 상세, 매칭 후보 선별(`AP-MATCH-004`), 수동 구매(`ESCROW-BUY-001`)다. 판매자 본인 목록(`GET /api/listings/mine`)만 예외로 보여 준다. `POST /api/listings/{listingId}/reactivate`가 NULL로 되돌리는 유일한 경로다 |
| `version` | `INT` | NOT NULL, DEFAULT 0 | — | — | 공개 | 변경 동시성 토큰 |
| `created_at` | `DATETIME(6)` | NOT NULL | — | `ix_listing_recovery` | 공개 | 등록 시각. 에이전트·복구 스캔 매칭의 매물 우선순위 축(AP-MATCH-003) |
| `updated_at` | `DATETIME(6)` | NOT NULL | — | — | 비노출 | 갱신 시각 |

`entry_no`를 JSON 배열로 둔 근거: 설계 §6·§7.1은 스탠딩에 **매수만큼의 입장번호**를 요구하고, 같은 절은 "`row_no`와 `entry_no`는 별도 컬럼"이라며 좌석유형에 따라 한 컬럼의 의미가 바뀌는 설계를 금지한다. 따라서 `seat_numbers`는 지정석 좌석번호 전용, `entry_no`는 스탠딩 입장번호 전용으로 분리한다. `max_front_number`는 `RESERVED`에서 `seat_numbers`, `STANDING`에서 `entry_no`의 **모든 번호**와 비교한다. 배열의 번호가 하나라도 상한을 넘으면 불일치이며, 최솟값만 보지 않는다(AP-MATCH-005, `SRCH-FLT-007`).

### 3.7 `listing_dutch`

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `listing_id` | `BIGINT` | NOT NULL | PK, FK → `listing.id` | PK가 1:1을 보장 | 공개 | 소유 매물. 공유 기본키로 더치 파라미터를 1:1로 붙인다 |
| `start_price` | `INT` | NOT NULL | — | — | 공개 | 시작가. `start_price <= listing.face_value` |
| `floor_price` | `INT` | NOT NULL | — | — | 공개 | 최저가 |
| `step_amount` | `INT` | NOT NULL | — | — | 공개 | 하락폭 |
| `step_interval_min` | `INT` | NOT NULL | — | — | 공개 | 하락 간격(분) |
| `started_at` | `DATETIME(6)` | NOT NULL | — | `ix_dutch_started (started_at)` | 공개 | 하락 기준 시각. 현재가 = `max(floor_price, start_price - step_amount × ⌊(now - started_at)/step_interval_min⌋)` |

가격 갱신 UPDATE와 가격 변동 이력 테이블은 만들지 않는다. 수식이 곧 이력이다(설계 §2.1).

### 3.8 `agent`

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | `ix_agent_candidate` | 본인 | 에이전트 식별자. 같은 `created_at`일 때의 우선순위 결정 축 |
| `user_id` | `BIGINT` | NOT NULL | FK → `user.id` | `ix_agent_user (user_id, status)` | 본인 | 구매자 |
| `payment_method_id` | `BIGINT` | NOT NULL | FK → `payment_method.id` | `ix_agent_payment_method (payment_method_id, status)` | 본인 | 사용할 자동결제 카드 하나. 해지 시 이 인덱스로 종료 대상 `ACTIVE` 에이전트를 찾는다 |
| `performance_id` | `BIGINT` | NOT NULL | FK → `performance.id` | `ix_agent_candidate` | 본인 | 공연 조건(필수) |
| `session_id` | `BIGINT` | NULL | FK → `performance_session.id` | `ix_agent_candidate` | 본인 | 회차 조건. NULL이면 전 회차 허용 |
| `max_unit_price` | `INT` | NOT NULL | — | `ix_agent_candidate` | 본인 | 장당 최대가격. `max_unit_price >= 체결 단가`만 후보다 |
| `quantity` | `INT` | NOT NULL | — | `ix_agent_candidate` | 본인 | 매수. 정확히 일치해야 한다 |
| `seat_type` | `VARCHAR(20)` | NULL | — | — | 본인 | 좌석유형 조건. NULL이면 둘 다 허용 |
| `seat_grades` | `JSON` | NOT NULL, DEFAULT (`'[]'`) | — | — | 본인 | 좌석등급 복수 조건. `[]`는 제한 없음 |
| `floors` | `JSON` | NOT NULL, DEFAULT (`'[]'`) | — | — | 본인 | 층 복수 조건. `[]`는 제한 없음 |
| `max_front_number` | `INT` | NULL | — | — | 본인 | 앞번호 상한. NULL이면 제한 없음. 좌석유형을 선택했을 때만 입력 가능 |
| `adjacent_only` | `BOOLEAN` | NOT NULL, DEFAULT FALSE | — | — | 본인 | 연석 조건. FALSE는 제한 없음. TRUE는 `RESERVED` 2매 이상에서만 설정 가능하고 `seller_attested_adjacent = TRUE` 매물만 후보로 삼는다 |
| `delivery_methods` | `JSON` | NOT NULL, DEFAULT (`'[]'`) | — | — | 본인 | 허용 거래방식 복수 조건. `[]`는 네 방식 전부 허용 |
| `min_seller_trust_score` | `DECIMAL(3,2)` | NULL | — | — | 본인 | 판매자 최소평점. NULL이면 제한 없음 |
| `expires_at` | `DATETIME(6)` | NOT NULL | — | `ix_agent_expiry (status, expires_at)` | 본인 | 만료 시각. 현재부터 최대 24시간이며 공연 마지막 회차 시작시각을 넘지 못한다 |
| `status` | `VARCHAR(30)` | NOT NULL, DEFAULT `'ACTIVE'` | — | `ix_agent_candidate`, `ix_agent_expiry` | 본인 | `ACTIVE`·`PAYMENT_PENDING`·`DONE`·`PAYMENT_FAILED`·`PAYMENT_METHOD_INVALID`·`CANCELLED`·`EXPIRED` |
| `version` | `INT` | NOT NULL, DEFAULT 0 | — | — | 본인 | 변경 동시성 토큰 |
| `created_at` | `DATETIME(6)` | NOT NULL | — | `ix_agent_candidate` | 본인 | 우선순위 축. **수정·연장 시 현재 시각으로 갱신해 대기열 뒤로 이동한다**(AP-REG-004) |
| `updated_at` | `DATETIME(6)` | NOT NULL | — | — | 비노출 | 갱신 시각 |

`session_id`는 `performance_id`에 속한 회차여야 하며 애플리케이션이 검증한다. 인덱스 대상 스칼라 조건은 타입 컬럼이고 복수 선택 세 개만 JSON 배열이다(동결된 canonical agent schema).

### 3.9 `payment`

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 본인 | 결제 식별자 |
| `listing_id` | `BIGINT` | NOT NULL | FK → `listing.id` | `ix_payment_listing (listing_id, status)` | 본인 | 대상 매물 |
| `agent_id` | `BIGINT` | NULL | FK → `agent.id` | `ux_payment_agent` | 본인 | 자동구매 에이전트. 수동·가격제안 결제는 NULL이고, non-null 값은 유일하다 |
| `buyer_id` | `BIGINT` | NOT NULL | FK → `user.id` | `ix_payment_buyer (buyer_id, created_at)` | 본인 | 구매자 |
| `payment_method_id` | `BIGINT` | NULL | FK → `payment_method.id` | `ix_payment_method_open (payment_method_id, status)` | 본인 | 자동구매의 정기결제 카드. 일반 카드 결제 경로는 NULL |
| `unit_price` | `INT` | NOT NULL | — | — | 본인 | 체결 시각의 장당 단가 스냅샷. 더치 하락은 이 값을 바꾸지 않는다 |
| `quantity` | `INT` | NOT NULL | — | — | 본인 | 매수 스냅샷 |
| `shipping_fee` | `INT` | NOT NULL | — | — | 본인 | `SHIPPING`이면 3,000, 그 외 0 |
| `total_amount` | `INT` | NOT NULL | — | — | 본인 | `unit_price × quantity + shipping_fee`. 승인 요청 금액이자 대사 축의 금액 |
| `institution_tx_id` | `VARCHAR(20)` | NULL | — | `ux_payment_institution_tx` | 비노출 | 승인 호출에 사용할 기관거래고유번호(20자리). 마커 커밋 전에는 NULL이며 채번 후 재사용하지 않는다 |
| `idempotency_key` | `CHAR(36)` | NULL | 논리 참조(`idempotency_record.id`, **FK 제약 없음**) | `ix_payment_idem (idempotency_key)` | 비노출 | **원문 HTTP 헤더 값이 아니다.** 요청을 보호한 멱등 레코드의 내부 식별자를 담는다. FK 제약을 두지 않는 이유는 `ix_idempotency_created`로 보관 기간이 지난 `idempotency_record` 행을 삭제할 때 `RESTRICT`가 정리를 영구히 막지 않게 하기 위해서다(§4.4). 매칭 서비스가 시작한 자동구매 결제는 HTTP 요청이 없으므로 NULL |
| `request_fingerprint` | `CHAR(64)` | NULL | — | — | 비노출 | 결제 요청 payload의 SHA-256. 멱등 레코드 정리 후에도 결제 행 단독으로 같은 요청을 판별하기 위해 보존한다 |
| `status` | `VARCHAR(30)` | NOT NULL, DEFAULT `'REQUESTED'` | — | `ix_payment_recovery` | 본인 | `REQUESTED`·`UNKNOWN`·`SUCCEEDED`·`FAILED`·`REVIEW_REQUIRED`·`CANCELLED` |
| `unknown_since` | `DATETIME(6)` | NULL | — | `ix_payment_recovery` | 비노출 | `UNKNOWN` 진입 시각. 5·15·30·60·120초 대사 시점과 120초 경과 후 `REVIEW_REQUIRED` 전이의 기준 |
| `provider_request_id` | `CHAR(36)` | NULL | — | `ux_payment_provider_request` | 비노출 | GETIT이 생성한 불변 UUID. 하나의 금융 작업을 식별한다 |
| `provider_transaction_id` | `VARCHAR(32)` | NULL | — | — | 비노출 | 제공자가 반환한 거래 식별자. 정기결제 즉시 결제는 이 값을 반환하지 않으므로 자동구매에서는 항상 NULL이고, 일반 카드 결제 경로만 `REC.transactionUniqueNo`(Long)를 문자열로 저장한다 |
| `provider_request_started_at` | `DATETIME(6)` | NULL | — | — | 비노출 | 승인 호출 시작 시각. **non-null이 되는 순간부터 어떤 재시도·재시작도 이력 조회만 수행한다**(AP-PAY-002) |
| `provider_pay_date` | `DATE` | NULL | — | — | 비노출 | 승인에 사용한 `payDate`. 이력 대사 축 (구독, 결제일, 금액)의 결제일을 자정 경계와 무관하게 고정한다 |
| `history_count_snapshot` | `INT` | NULL | — | — | 비노출 | 승인 호출 직전에 조회한 같은 (구독, 결제일, 금액) 이력 건수. 대사는 이 값의 증가 여부로 유실 응답을 판별한다 |
| `created_at` | `DATETIME(6)` | NOT NULL | — | — | 본인 | 선점 트랜잭션 시각 |
| `updated_at` | `DATETIME(6)` | NOT NULL | — | `ix_payment_recovery` | 비노출 | 갱신 시각 |

`provider_pay_date`와 `history_count_snapshot`은 브리프의 최소 필드 목록에 없지만 AP-PAY-002가 "(구독, 결제일, 금액)의 사전 이력 건수 스냅샷"을 마커와 함께 커밋하도록 요구하고, 제공자 이력 항목에 거래 식별자가 없어 이 두 값 없이는 유실 응답을 결정적으로 판별할 수 없다. 따라서 마커 트랜잭션에서 `provider_request_id`·`institution_tx_id`·`provider_request_started_at`과 함께 기록한다.

**직렬화 불변식**: 같은 `payment_method_id`에 `REQUESTED` 또는 `UNKNOWN` 결제가 있으면 새 승인 호출을 지연한다. `ix_payment_method_open`이 이 검사를 인덱스 한 번으로 끝낸다.

### 3.10 `` `order` ``

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 본인 | 주문 식별자 |
| `payment_id` | `BIGINT` | NOT NULL | FK → `payment.id` | `ux_order_payment` | 본인 | 승인된 결제. 결제 하나에 주문 하나 |
| `listing_id` | `BIGINT` | NOT NULL | FK → `listing.id` | `ux_order_listing` | 본인 | 매물. 매물 하나에 주문 하나(이중 판매 차단) |
| `buyer_id` | `BIGINT` | NOT NULL | FK → `user.id` | `ix_order_buyer (buyer_id, status)` | 본인 | 구매자 |
| `agent_id` | `BIGINT` | NULL | FK → `agent.id` | `ux_order_agent` | 본인 | 자동구매 에이전트. 수동 주문은 NULL, non-null 값은 유일 |
| `price` | `INT` | NOT NULL | — | — | 본인 | 체결 장당 단가 스냅샷. **정본 필드명은 `price`이며 API의 `unitPrice`가 이 컬럼에 대응한다** |
| `quantity` | `INT` | NOT NULL | — | — | 본인 | 매수 |
| `shipping_fee` | `INT` | NOT NULL | — | — | 본인 | 선택된 거래방식이 `SHIPPING`일 때만 3,000 |
| `total_amount` | `INT` | NOT NULL | — | — | 본인 | `price × quantity + shipping_fee`. 정산액과 환불액이 모두 이 값이며 플랫폼 수수료는 0원 |
| `delivery_method` | `VARCHAR(20)` | NOT NULL | — | — | 본인 | 교집합에서 `PIN → ONSITE → SHIPPING → OTHER` 순서로 서버가 고른 실제 거래방식 하나 |
| `status` | `VARCHAR(30)` | NOT NULL, DEFAULT `'PAID'` | — | `ix_order_autoconfirm (status, created_at)` | 본인 | `PAID`·`TICKET_SENT`·`CONFIRMED`·`REFUND_PENDING`·`CANCELLED`·`DISPUTED`·`REFUNDED` |
| `version` | `INT` | NOT NULL, DEFAULT 0 | — | — | 본인 | 변경 동시성 토큰 |
| `created_at` | `DATETIME(6)` | NOT NULL | — | `ix_order_autoconfirm` | 본인 | 체결 시각 |
| `updated_at` | `DATETIME(6)` | NOT NULL | — | — | 비노출 | 갱신 시각 |

자동확정 기준 시각은 `listing → performance_session.starts_at + 24h`로 조인해 계산하며 별도 컬럼을 두지 않는다. 거래방식과 판매자의 발송 표시 시각은 자동확정 시각을 바꾸지 않는다(AP-ORDER-003). 판매자는 `listing.seller_id`로 조회하므로 주문에 판매자 컬럼을 중복하지 않는다.

### 3.11 `settlement`

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 본인 | 정산 식별자 |
| `order_id` | `BIGINT` | NOT NULL | FK → `` `order`.id `` | `ux_settlement_order` | 본인 | 대상 주문. 주문과 1:1 |
| `seller_id` | `BIGINT` | NOT NULL | FK → `user.id` | `ix_settlement_seller (seller_id, status)` | 본인 | 정산 수취 판매자 |
| `linked_account_id` | `BIGINT` | NULL | FK → `linked_account.id` | — | 본인 | 판매자 인증 계좌. 이체 실행 전에는 non-null이어야 하고 인증 계좌가 없으면 `REQUESTED`로 보류한다 |
| `amount` | `INT` | NOT NULL | — | — | 본인 | `order.total_amount` 전액(상품금액 + 배송비, 수수료 0원) |
| `provider_request_id` | `CHAR(36)` | NOT NULL | — | `ux_settlement_provider_request` | 비노출 | 내부 요청 ID(UUID). 이체 요약 텍스트에 기록해 응답 유실 시 계좌 거래 내역에서 원거래를 찾는 상관 키 |
| `institution_tx_id` | `VARCHAR(20)` | NOT NULL | — | `ux_settlement_institution` | 비노출 | 이체 호출의 기관거래고유번호(20자리) |
| `provider_transaction_id` | `VARCHAR(32)` | NULL | — | — | 비노출 | 이체 응답이 반환한 입금 레그 `transactionUniqueNo`(Long)를 문자열로 저장 |
| `provider_request_started_at` | `DATETIME(6)` | NULL | — | — | 비노출 | 이체 직전 마커 커밋 시각. non-null이면 그 작업에 두 번째 이체를 발행하지 않는다 |
| `status` | `VARCHAR(30)` | NOT NULL, DEFAULT `'REQUESTED'` | — | `ix_settlement_recovery (status, updated_at)` | 본인 | `REQUESTED`·`UNKNOWN`·`SUCCEEDED`·`FAILED`·`REVIEW_REQUIRED` |
| `created_at` | `DATETIME(6)` | NOT NULL | — | — | 본인 | 구매확정·자동확정 트랜잭션 시각 |
| `updated_at` | `DATETIME(6)` | NOT NULL | — | `ix_settlement_recovery` | 비노출 | 갱신 시각 |

`linked_account_id`의 NULL 허용은 설계 §10(`settlement`에 `linked_account_id`를 필수처럼 나열)과 **의도적으로 다른 결정**이다. AP-ORDER-002가 `order CONFIRMED`와 `settlement REQUESTED`를 한 트랜잭션으로 요구하므로, 판매자 인증 계좌가 아직 없을 때 정산 행 생성이 막히면 주문이 종결 불가 상태로 남는다. 따라서 `refund`와 같은 형태로 인증 계좌가 없으면 `REQUESTED`로 보류하고 계좌 연결을 안내하며, 외부 이체 실행 전에는 non-null이어야 한다.

**플랫폼 정산 계좌는 DB 엔터티가 아니다.** 정산·환불 이체의 출금 계좌(`withdrawalAccountNo`)와 그 계좌를 소유한 플랫폼 계정의 `userKey`는 **애플리케이션 설정값**(환경 변수·설정 파일)이며 테이블도 컬럼도 만들지 않는다. 값이 하나뿐이고 사용자별로 갈라지지 않으므로 엔터티로 만들 이유가 없다. 데모에서는 이 계좌에 **계좌 입금 API로 시드 금액을 넣어** 잔액을 마련한다. 카드 승인금은 샌드박스에서 이 계좌로 실제로 흘러들어오지 않으며, 에스크로는 어디까지나 **논리적**이다(AP-ORDER-001). 그 결과 잔액 부족(`A1014`)이나 한도 초과(`A1016`·`A1017`)로 이체가 `FAILED`가 될 수 있고, 이 경우는 §5.5·§5.6의 `FAILED → REQUESTED` 복구 경로(정산·환불 복구 서비스의 지수 백오프 재시도, 최대 5회)를 그대로 탄다.

같은 성격의 설정값이 하나 더 있다. `createSubscriptionService`가 요구하는 `merchantId`와 `category`는 **데모 초기화 시 GETIT이 한 번 등록·고정하는 설정값**이다(가맹점 1개, 활성 카테고리 1개). 결제수단마다 달라지지 않으므로 컬럼도 테이블도 두지 않는다. 따라서 `E4033`(가맹점 없음)과 `E4104`(미등록·비활성 카테고리)는 사용자 입력으로는 발생할 수 없고 **초기화 오류로만 발생**한다.

### 3.12 `refund`

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 본인 | 환불 식별자 |
| `order_id` | `BIGINT` | NULL | FK → `` `order`.id `` | `ux_refund_order` | 본인 | 대상 주문. **승인 보상 환불만 NULL**이다(주문이 존재하지 않으므로) |
| `payment_id` | `BIGINT` | NOT NULL | FK → `payment.id` | `ux_refund_payment` | 본인 | 상쇄 대상 결제. 환불은 결제와 1:1 |
| `linked_account_id` | `BIGINT` | NULL | FK → `linked_account.id` | — | 본인 | 구매자 인증 계좌. 구매자가 계좌를 연결하기 전에는 NULL이며 외부 이체에는 non-null이 필수다 |
| `amount` | `INT` | NOT NULL | — | — | 본인 | 배송비를 포함한 결제 전액. 부분 환불은 없다 |
| `cause` | `VARCHAR(30)` | NOT NULL | — | — | 본인 | `SELLER_CANCEL`·`DISPUTE_BUYER_WON`·`APPROVAL_COMPENSATION`. 이체 성공 시 주문을 `CANCELLED`(판매자 취소)와 `REFUNDED`(구매자 승소)로 나누는 근거이며 보상 환불은 주문이 없다 |
| `provider_request_id` | `CHAR(36)` | NULL | — | `ux_refund_provider_request` | 비노출 | 내부 요청 ID(UUID). 첫 이체 시도 직전의 마커 트랜잭션에서 부여하며 그때부터 non-null이다. 이체 요약 텍스트에 기록해 유실 응답을 대사한다 |
| `institution_tx_id` | `VARCHAR(20)` | NULL | — | `ux_refund_institution` | 비노출 | 이체 호출의 기관거래고유번호. 마커 전에는 NULL, 이후 non-null이며 존재할 때 유일 |
| `provider_transaction_id` | `VARCHAR(32)` | NULL | — | — | 비노출 | 이체 응답의 입금 레그 `transactionUniqueNo` |
| `provider_request_started_at` | `DATETIME(6)` | NULL | — | — | 비노출 | 이체 직전 마커 커밋 시각 |
| `status` | `VARCHAR(30)` | NOT NULL, DEFAULT `'REQUESTED'` | — | `ix_refund_recovery (status, updated_at)` | 본인 | `REQUESTED`·`UNKNOWN`·`SUCCEEDED`·`FAILED`·`REVIEW_REQUIRED` |
| `created_at` | `DATETIME(6)` | NOT NULL | — | — | 본인 | 환불 생성 트랜잭션 시각 |
| `updated_at` | `DATETIME(6)` | NOT NULL | — | `ix_refund_recovery` | 비노출 | 갱신 시각 |

환불은 **플랫폼 정산 계좌 → 구매자 인증 계좌 이체**이며 어떤 경로에서도 카드 거래 취소를 호출하지 않는다. 근거는 카드 원문·CVC 필수, 정기결제 즉시 결제의 취소 식별자 부재, 청구서 발행 후 취소 불가라는 세 제약이다(제공자 계약 문서).

`settlement`과 `refund`의 마커 3개 컬럼은 **현재 유효한 이체 시도**를 가리킨다. 명확히 `FAILED`로 확정된 이체를 계좌 수정 후 재시도하면 새 `PREPARED` `financial_operation`을 만들고 그 값으로 세 컬럼을 갱신한다. 직전 시도의 값은 자신의 `financial_operation` 행에 그대로 남아 감사 가능하다. 반면 **조회(`HISTORY_LOOKUP`)의 새 봉투 ID는 절대 이 컬럼을 덮어쓰지 않고 별도 `financial_operation` 행으로만 기록한다.**

### 3.13 `financial_operation`

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | ADMIN | 작업 식별자 |
| `owner_type` | `VARCHAR(30)` | NOT NULL | — | `ix_fin_op_owner (owner_type, owner_id, created_at)` | ADMIN | `PAYMENT_METHOD`·`LINKED_ACCOUNT`·`PAYMENT`·`SETTLEMENT`·`REFUND` |
| `owner_id` | `BIGINT` | NOT NULL | 다형 참조(FK 없음) | `ix_fin_op_owner` | ADMIN | 소유 엔터티의 PK |
| `operation_type` | `VARCHAR(30)` | NOT NULL | — | — | ADMIN | `SUBSCRIPTION_REGISTER`·`SUBSCRIPTION_UPDATE`·`SUBSCRIPTION_CANCEL`·`ACCOUNT_AUTH_OPEN`·`ACCOUNT_AUTH_CHECK`·`CARD_AUTHORIZE`·`ACCOUNT_TRANSFER`·`HISTORY_LOOKUP`. **카드 취소 operation은 존재하지 않는다** |
| `parent_operation_id` | `BIGINT` | NULL | FK → `financial_operation.id` | `ix_fin_op_parent (parent_operation_id)` | ADMIN | 원 mutation은 NULL. 조회·멱등 취소 재호출·확정 실패 후 재시도는 원 작업을 non-null로 참조한다 |
| `provider_request_id` | `CHAR(36)` | NOT NULL | — | `ux_financial_operation_request` | 비노출 | 이 작업의 내부 요청 ID(UUID) |
| `institution_tx_id` | `VARCHAR(20)` | NOT NULL | — | `ux_financial_operation_institution` | 비노출 | 이 작업의 기관거래고유번호. `PREPARED`에서 채번해 커밋하며 작업마다 새 값을 쓰고 재사용하지 않는다 |
| `provider_transaction_id` | `VARCHAR(32)` | NULL | — | — | 비노출 | 제공자가 반환한 거래 식별자 또는 조회로 찾아낸 원거래 식별자 |
| `request_started_at` | `DATETIME(6)` | NULL | — | — | 비노출 | `PREPARED → STARTED` 전이 시각. non-null이면 이 작업의 mutation을 다시 보내지 않는다 |
| `status` | `VARCHAR(30)` | NOT NULL, DEFAULT `'PREPARED'` | — | `ix_fin_op_status (status, updated_at)` | ADMIN | `PREPARED`·`STARTED`·`UNKNOWN`·`SUCCEEDED`·`FAILED`·`REVIEW_REQUIRED` |
| `created_at` | `DATETIME(6)` | NOT NULL | — | — | ADMIN | 마커 커밋 시각 |
| `updated_at` | `DATETIME(6)` | NOT NULL | — | `ix_fin_op_status` | ADMIN | 갱신 시각 |

`owner_type`·`operation_type` 조합의 허용 목록은 다음과 같다.

| `owner_type` | 허용 `operation_type` |
|---|---|
| `PAYMENT_METHOD` | `SUBSCRIPTION_REGISTER`, `SUBSCRIPTION_UPDATE`, `SUBSCRIPTION_CANCEL`, `HISTORY_LOOKUP` |
| `LINKED_ACCOUNT` | `ACCOUNT_AUTH_OPEN`, `ACCOUNT_AUTH_CHECK`, `HISTORY_LOOKUP` |
| `PAYMENT` | `CARD_AUTHORIZE`, `HISTORY_LOOKUP` |
| `SETTLEMENT` | `ACCOUNT_TRANSFER`, `HISTORY_LOOKUP` |
| `REFUND` | `ACCOUNT_TRANSFER`, `HISTORY_LOOKUP` |

### 3.14 `notification`

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 본인 | 알림 식별자 |
| `user_id` | `BIGINT` | NOT NULL | FK → `user.id` | `ix_notification_user (user_id, created_at)` | 본인 | 수신자 |
| `type` | `VARCHAR(40)` | NOT NULL | — | — | 본인 | 알림 종류(체결, 결제 실패, 확인 대기, 정산, 환불 등) |
| `ref_id` | `BIGINT` | NULL | 논리 참조 | — | 본인 | 관련 리소스 PK(주로 `order.id` 또는 `agent.id`) |
| `title` | `VARCHAR(120)` | NOT NULL | — | — | 본인 | 제목 |
| `body` | `VARCHAR(500)` | NOT NULL | — | — | 본인 | 본문. 제공자 원문 payload, 카드번호 전체, CVC, 기관 인증정보, 내부 정기결제 식별자를 넣지 않는다 |
| `read_at` | `DATETIME(6)` | NULL | — | — | 본인 | 읽은 시각 |
| `created_at` | `DATETIME(6)` | NOT NULL | — | `ix_notification_user` | 본인 | 저장 시각. 결과 트랜잭션 안에서 커밋하고 SMS는 `afterCommit`에서 발송한다 |

SMS 발송 결과는 저장하지 않는다. SMS는 보조 알림이고 거래 상태의 원본이 아니며, 실패해도 이 행이 같은 내용을 웹 알림함에 남긴다(AP-NOTIFY-002).

### 3.15 `price_offer` (공유 경계)

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 본인 | 제안 식별자 |
| `listing_id` | `BIGINT` | NOT NULL | FK → `listing.id` | `ix_price_offer_listing (listing_id, status)` | 본인 | 대상 매물 |
| `room_id` | `BIGINT` | NOT NULL | 논리 참조(`chat_room`) | — | 본인 | 제안이 표시되는 채팅방. `chat_room`은 본 ERD 범위 밖이다 |
| `buyer_id` | `BIGINT` | NOT NULL | FK → `user.id` | `ix_price_offer_buyer (buyer_id, listing_id)` | 본인 | 제안자. 구매자별·매물별 최대 3회, 동시 `PENDING` 하나 |
| `offered_price` | `INT` | NOT NULL | — | — | 본인 | 제안 장당 단가 |
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'PENDING'` | — | `ix_price_offer_listing` | 본인 | `PENDING`·`ACCEPTED`·`PAID`·`REJECTED`·`WITHDRAWN`·`EXPIRED` |
| `expires_at` | `DATETIME(6)` | NULL | — | `ix_price_offer_expiry (status, expires_at)` | 본인 | `ACCEPTED` 이후의 10분 예약 만료 시각 |
| `created_at` | `DATETIME(6)` | NOT NULL | — | — | 본인 | 생성 시각 |
| `updated_at` | `DATETIME(6)` | NOT NULL | — | — | 비노출 | 갱신 시각 |

자동구매가 이 엔터티에서 소비하는 것은 두 가지뿐이다. `ACCEPTED` 예약이 `listing.status = RESERVED`로 매칭을 차단하는 것, 그리고 만료·철회로 매물이 `AVAILABLE`로 복귀할 때 매칭 트리거가 발생하는 것이다. 제안 횟수·최소 제안가·수락 규칙 전체는 설계 §13이 원본이다.

### 3.16 `dispute` (공유 경계)

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 본인 | 분쟁 식별자 |
| `order_id` | `BIGINT` | NOT NULL | FK → `` `order`.id `` | `ix_dispute_order (order_id, status)` | 본인 | 대상 주문. 주문당 `OPEN` 분쟁은 하나이며 애플리케이션이 보장한다 |
| `reason` | `VARCHAR(40)` | NOT NULL | — | — | 본인 | `TICKET_NOT_DELIVERED`·`TICKET_INFO_MISMATCH`·`FALSE_ADJACENCY`·`UNUSABLE_OR_DUPLICATE_TICKET`·`FALSE_FACE_VALUE`·`OTHER` |
| `description` | `VARCHAR(1000)` | NOT NULL | — | — | 본인 | 필수 설명 |
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'OPEN'` | — | `ix_dispute_order` | 본인 | `OPEN`·`RESOLVED` |
| `resolution` | `VARCHAR(20)` | NULL | — | — | 본인 | `BUYER_WON`·`SELLER_WON`. `RESOLVED`일 때만 non-null |
| `resolved_by` | `BIGINT` | NULL | FK → `user.id` | — | ADMIN | 판정한 관리자. `seller_violation`의 감사 근거 |
| `resolved_at` | `DATETIME(6)` | NULL | — | — | 본인 | 판정 시각 |
| `version` | `INT` | NOT NULL, DEFAULT 0 | — | — | 본인 | 변경 동시성 토큰 |
| `created_at` | `DATETIME(6)` | NOT NULL | — | — | 본인 | 접수 시각 |
| `updated_at` | `DATETIME(6)` | NOT NULL | — | — | 비노출 | 갱신 시각 |

### 3.17 `dispute_evidence` (공유 경계)

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 본인 | 증빙 식별자 |
| `dispute_id` | `BIGINT` | NOT NULL | FK → `dispute.id` | `ix_dispute_evidence_dispute (dispute_id)` | 본인 | 소속 분쟁. 분쟁당 이미지 최대 3장 + 영상 최대 1개이며 애플리케이션이 검증한다 |
| `file_path` | `VARCHAR(512)` | NOT NULL | — | — | 비노출 | 앱 서버 로컬 디스크 경로. 사용자에게는 다운로드 엔드포인트로만 제공한다 |
| `original_name` | `VARCHAR(255)` | NOT NULL | — | — | 본인 | 업로드 원본 파일명 |
| `mime_type` | `VARCHAR(100)` | NOT NULL | — | — | 본인 | `image/jpeg`·`image/png`·`video/mp4`만 허용한다. 확장자가 아니라 실제 MIME으로 판정하며, 영상과 이미지는 같은 테이블에서 이 값으로만 구분한다(새 테이블 없음, `ESCROW-DISPUTE-003`) |
| `size` | `INT` | NOT NULL | — | — | 본인 | 바이트 크기. 이미지는 장당 5MB 이하, 영상은 20MB 이하(재생 30초 이하) |

### 3.18 `seller_violation`

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | ADMIN | 위반 기록 식별자 |
| `seller_id` | `BIGINT` | NOT NULL | FK → `user.id` | `ux_seller_violation_sequence (seller_id, sequence_no)` | 본인 | 제재 대상 판매자 |
| `dispute_id` | `BIGINT` | NOT NULL | FK → `dispute.id` | `ux_seller_violation_dispute` | ADMIN | 근거 분쟁. 판정 관리자는 `dispute.resolved_by`로 추적한다. 한 분쟁이 두 번 제재를 만들지 못하게 유일하다 |
| `type` | `VARCHAR(30)` | NOT NULL | — | — | 본인 | `FALSE_ADJACENCY` 하나뿐이다 |
| `sequence_no` | `INT` | NOT NULL | — | `ux_seller_violation_sequence` | 본인 | 누적 확정 횟수(1·2·3…). 1회 7일, 2회 30일, 3회 이상 영구 정지를 결정한다 |
| `suspended_until` | `DATETIME(6)` | NULL | — | — | 본인 | 임시 정지 종료 시각. 영구 정지는 NULL |
| `created_at` | `DATETIME(6)` | NOT NULL | — | — | 본인 | 확정 시각 |

벌금·보증금·잔액 차감 컬럼은 만들지 않으며 `user.trust_score`도 이 기록으로 직접 차감하지 않는다(AP-ORDER-006).

### 3.19 `idempotency_record`

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `CHAR(36)` | NOT NULL | PK | — | 비노출 | 멱등 레코드 식별자(UUID). 기본키가 `VARCHAR` 계열인 유일한 예외이며 `payment.idempotency_key`가 이 값을 **논리적으로** 참조한다(FK 제약 없음 — 보관 기간 경과분 정리가 `payment`를 건드리지 않고 삭제될 수 있어야 한다) |
| `owner_user_id` | `BIGINT` | NOT NULL | FK → `user.id` | `ux_idempotency_scope` | 비노출 | 인증 사용자. 다른 사용자의 키와 절대 충돌하지 않는다 |
| `operation` | `VARCHAR(60)` | NOT NULL | — | — | 비노출 | 논리 명령명(예: `CREATE_AUTOMATIC_PURCHASE`) |
| `resource_type` | `VARCHAR(40)` | NOT NULL | — | — | 비노출 | 대상 리소스 종류(예: `AGENT`, `PAYMENT_METHOD`, `REFUND`) |
| `resource_id` | `BIGINT` | NULL | 논리 참조 | — | 비노출 | 확정된 리소스 PK. 생성 결과가 나오기 전에는 NULL |
| `resource_scope_key` | `VARCHAR(120)` | NOT NULL | — | `ux_idempotency_scope` | 비노출 | **항상 non-null.** 기존 리소스는 `<resource-type>:<id>`, 생성 결과가 없을 때는 `CREATE:<정규 라우트 템플릿>`(예: `CREATE:/api/automatic-purchases`) |
| `method` | `VARCHAR(10)` | NOT NULL | — | `ux_idempotency_scope` | 비노출 | 정규화된 HTTP 메서드 |
| `route_template` | `VARCHAR(200)` | NOT NULL | — | `ux_idempotency_scope` | 비노출 | 정규 라우트 템플릿. 실제 파라미터가 박힌 경로 원문을 저장하지 않는다 |
| `` `key` `` | `VARCHAR(200)` | NOT NULL | — | `ux_idempotency_scope` | 비노출 | 클라이언트가 보낸 `Idempotency-Key` 원문. MySQL 예약어이므로 백틱으로 감싼다. 원문 키는 이 유니크 인덱스 범위 안에서만 유일하다 |
| `request_fingerprint` | `CHAR(64)` | NOT NULL | — | — | 비노출 | 메서드·경로·본문의 SHA-256. 같은 값은 원 응답 재생, 다른 값은 409 `IDEMPOTENCY_KEY_REUSED` |
| `response_status` | `INT` | NULL | — | — | 비노출 | 저장된 원 응답 상태 코드 |
| `response_headers` | `JSON` | NULL | — | — | 비노출 | 사용자에게 안전한 원 응답 헤더 |
| `response_body` | `JSON` | NULL | — | — | 비노출 | 사용자에게 안전한 원 응답 본문. 제공자 원문 payload는 넣지 않는다 |
| `created_at` | `DATETIME(6)` | NOT NULL | — | `ix_idempotency_created (created_at)` | 비노출 | 생성 시각. 보관 기간 경과분 정리에 사용한다 |

재생은 `version`·상태 검사보다 앞선다. 따라서 같은 payload의 재요청은 새 결제·정산·환불을 만들지 않고 원 응답을 그대로 돌려준다.

### 3.20 `phone_verification` (계정 영역)

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 본인 | 인증 시도 식별자 |
| `user_id` | `BIGINT` | NOT NULL | FK → `user.id` | `ix_phone_verification_user (user_id, created_at)` | 본인 | 인증을 요청한 회원 |
| `phone_number` | `VARCHAR(20)` | NOT NULL | — | — | 본인 | 인증 대상 번호 |
| `code_hash` | `VARCHAR(100)` | NOT NULL | — | — | 비노출 | 6자리 코드의 해시. **코드 원문은 저장하지 않는다** |
| `expires_at` | `DATETIME(6)` | NOT NULL | — | — | 본인 | 발급 후 3분 |
| `attempt_count` | `INT` | NOT NULL, DEFAULT 0 | — | — | 본인 | 실패 시도 횟수. 5회에 도달하면 폐기한다 |
| `consumed_at` | `DATETIME(6)` | NULL | — | — | 본인 | 검증 성공으로 소진된 시각. 미소진은 NULL |
| `created_at` | `DATETIME(6)` | NOT NULL | — | `ix_phone_verification_user` | 비노출 | 발급 시각 |

근거는 `account-api.md` §1.7이며 규범 문장은 `ACC-PHONE-002`(6자리·3분 만료·5회 실패 후 폐기)다. 수정 대상이 아니므로 `version`과 `updated_at`을 두지 않는다.

### 3.21 `performance_sync_run` (공연 카탈로그 영역)

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | ADMIN | 적재 실행 식별자 |
| `started_at` | `DATETIME(6)` | NOT NULL | — | `ix_sync_run_started (started_at)` | ADMIN | 실행 시작 시각 |
| `finished_at` | `DATETIME(6)` | NULL | — | — | ADMIN | 종료 시각. 진행 중이면 NULL |
| `attempted_count` | `INT` | NOT NULL | — | — | ADMIN | 시도한 공연 수 |
| `created_count` | `INT` | NOT NULL | — | — | ADMIN | 새로 만든 공연 수 |
| `updated_count` | `INT` | NOT NULL | — | — | ADMIN | 갱신한 공연 수 |
| `skipped_count` | `INT` | NOT NULL | — | — | ADMIN | 건너뛴 공연 수 |
| `budget_exhausted` | `BOOLEAN` | NOT NULL | — | — | ADMIN | 일일 호출 한도 소진으로 정상 종료했는지 |
| `failures` | `JSON` | NOT NULL, DEFAULT `('[]')` | — | — | ADMIN | 항목별 실패 목록. 원소는 `{ "kopisId": ..., "reason": ... }`이며 **KOPIS 응답 원문을 담지 않는다** |
| `created_at` | `DATETIME(6)` | NOT NULL | — | — | ADMIN | 행 생성 시각 |

근거는 `performance-catalog-api.md` §1.3이며 규범 문장은 `PERF-BATCH-006`이다. 수정·삭제가 없으므로 `version`과 `updated_at`을 두지 않는다.

### 3.22 `chat_room` (채팅 영역)

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 본인 | 방 식별자 |
| `listing_id` | `BIGINT` | NOT NULL | FK → `listing.id` | `ux_chat_room_listing_buyer (listing_id, buyer_id)` | 본인 | 대상 매물 |
| `buyer_id` | `BIGINT` | NOT NULL | FK → `user.id` | `ux_chat_room_listing_buyer`, `ix_chat_room_buyer (buyer_id, updated_at)` | 본인 | 구매자. 판매자는 `listing.seller_id`로 결정되므로 컬럼을 두지 않는다 |
| `order_id` | `BIGINT` | NULL | FK → `` `order`.id `` | — | 본인 | 체결 시 주문 생성 트랜잭션이 채운다 |
| `seller_last_read_message_id` | `BIGINT` | NULL | 논리 참조(`chat_message.id`) | — | 본인 | 판매자가 마지막으로 읽은 메시지. 안 읽은 수는 `id >` 비교로 센다 |
| `buyer_last_read_message_id` | `BIGINT` | NULL | 논리 참조(`chat_message.id`) | — | 본인 | 구매자가 마지막으로 읽은 메시지 |
| `read_only` | `BOOLEAN` | NOT NULL, DEFAULT FALSE | — | — | 본인 | TRUE면 조회만 가능하다. 비낙찰 방과 판매자가 내린 매물의 방이 여기에 해당한다 |
| `created_at` | `DATETIME(6)` | NOT NULL | — | — | 본인 | 생성 시각 |
| `updated_at` | `DATETIME(6)` | NOT NULL | — | `ix_chat_room_buyer` | 비노출 | 갱신 시각 |

컬럼 목록은 공유 계약 §3이 고정했다. `(listing_id, buyer_id)`에 유일 제약을 두어 매물 × 구매자 조합마다 방 하나를 강제한다(`OFFER-CHAT-001`·`OFFER-CHAT-002`). 두 `last_read_message_id`를 `chat_message`에 FK로 걸지 않는 이유는 방 생성 시점에 메시지가 없어 NULL이고, 순환 FK(`chat_room` → `chat_message` → `chat_room`)를 만들지 않기 위해서다. 사용자가 상태를 직접 바꾸는 리소스가 아니므로 `version`을 두지 않는다.

### 3.23 `chat_message` (채팅 영역)

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 본인 | 메시지 식별자이자 정렬·읽음 비교 축 |
| `room_id` | `BIGINT` | NOT NULL | FK → `chat_room.id` | `ix_chat_message_room (room_id, created_at, id)` | 본인 | 소속 방 |
| `sender_id` | `BIGINT` | NOT NULL | FK → `user.id` | — | 본인 | 발신 참여자 |
| `type` | `VARCHAR(20)` | NOT NULL | — | — | 본인 | `TEXT`·`IMAGE` |
| `text` | `VARCHAR(2000)` | NULL | — | — | 본인 | `type = TEXT`일 때 필수이며 공백만으로 이루어진 값을 금지한다. `IMAGE`는 NULL |
| `created_at` | `DATETIME(6)` | NOT NULL | — | `ix_chat_message_room` | 본인 | 전송 시각 |

컬럼 목록은 공유 계약 §3이 고정했다. 수정·삭제가 없으므로 `version`도 `updated_at`도 두지 않는다. 가격제안 상태 변화는 이 테이블에 행을 만들지 않는다(`OFFER-OFFER-012`).

### 3.24 `chat_message_image` (채팅 영역)

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 본인 | 이미지 식별자 |
| `message_id` | `BIGINT` | NOT NULL | FK → `chat_message.id` | `ix_chat_message_image_message (message_id)` | 본인 | 소속 메시지. 메시지당 1~5장 |
| `file_path` | `VARCHAR(512)` | NOT NULL | — | — | 비노출 | 앱 서버 로컬 디스크 경로. 사용자에게는 다운로드 경로로만 제공한다 |
| `original_name` | `VARCHAR(255)` | NOT NULL | — | — | 본인 | 업로드 원본 파일명 |
| `mime_type` | `VARCHAR(100)` | NOT NULL | — | — | 본인 | `image/jpeg`·`image/png`만 허용. 확장자가 아니라 바이트 스니핑 결과로 판정한다 |
| `size` | `INT` | NOT NULL | — | — | 본인 | 바이트 크기. 장당 5MB 이하 |
| `created_at` | `DATETIME(6)` | NOT NULL | — | — | 본인 | 생성 시각 |

컬럼 목록은 공유 계약 §3이 고정했다. 수정·삭제가 없으므로 `version`과 `updated_at`을 두지 않는다.

### 3.25 `review` (리뷰 영역)

| 컬럼 | MySQL 타입 | NULL/기본값 | PK/FK | 유니크/인덱스 | API 노출 | 설명 |
|---|---|---|---|---|---|---|
| `id` | `BIGINT` | NOT NULL, AI | PK | — | 공개 | 리뷰 식별자 |
| `order_id` | `BIGINT` | NOT NULL | FK → `` `order`.id `` | `ux_review_order (order_id)` | 공개 | 대상 주문. **주문당 리뷰 하나** |
| `reviewer_id` | `BIGINT` | NOT NULL | FK → `user.id` | — | 공개 | 작성자(그 주문의 구매자) |
| `seller_id` | `BIGINT` | NOT NULL | FK → `user.id` | `ix_review_seller (seller_id, created_at, id)` | 공개 | 평가 대상 판매자. 공개 프로필의 리뷰 목록 조회 축이다 |
| `score` | `INT` | NOT NULL | — | — | 공개 | 1~5 정수. 애플리케이션이 검증한다 |
| `comment` | `VARCHAR(1000)` | NULL | — | — | 공개 | 선택 입력 |
| `created_at` | `DATETIME(6)` | NOT NULL | — | `ix_review_seller` | 공개 | 작성 시각 |

컬럼 목록은 공유 계약 §3이 고정했다. `user.trust_score`는 이 테이블의 `score` 평균 캐시이며 리뷰가 하나도 없는 판매자는 NULL이다(§3.1). 수정·삭제가 없으므로 `version`과 `updated_at`을 두지 않는다(`ACC-REV-004`).

---

## 4. 제약과 인덱스

### 4.1 동결된 유니크·인덱스 정의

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
CREATE UNIQUE INDEX ux_user_email ON `user` (email);
CREATE UNIQUE INDEX ux_chat_room_listing_buyer ON chat_room (listing_id, buyer_id);
CREATE UNIQUE INDEX ux_review_order ON review (order_id);
CREATE INDEX ix_listing_recovery ON listing (status, deleted_at, created_at, id);
CREATE INDEX ix_payment_recovery ON payment (status, unknown_since, updated_at);
```

위 목록 중 `ux_user_email`·`ux_chat_room_listing_buyer`·`ux_review_order`는 §3.20–§3.25의 새 테이블·컬럼과 함께 들어온 것이며 근거는 각 절이 인용한다. `ix_listing_recovery`에 `deleted_at`이 들어간 이유는 `AVAILABLE` 매물 복구 스캔과 회차 경과 비활성 스케줄러가 둘 다 `status = 'AVAILABLE' AND deleted_at IS NULL`을 함께 읽기 때문이다(§3.6).

`ix_agent_candidate`의 성능 한계(명시): 후보 선별은 `max_unit_price >= :price` 범위 조건과 `session_id IS NULL OR session_id = :id` 형태의 OR 조건을 `created_at`·`id`보다 **앞선** 컬럼에서 쓴다. 범위·OR 술어 이후의 컬럼은 인덱스 순서를 제공하지 못하므로 우선순위 정렬은 filesort로 떨어진다. 6주 데모 규모(공연당 에이전트 수백 건)에서는 수용 가능하며, 후보 스캔 건수가 커지면 `(status, performance_id, quantity, created_at, id)`로 정렬 축을 앞당기고 가격·회차를 필터로 미루는 형태를 재검토한다.

### 4.2 유니크 제약의 해석

- MySQL은 유니크 인덱스에 NULL을 여러 개 허용한다. 따라서 `ux_order_agent`는 non-null 자동구매 에이전트마다 주문 하나를 강제하면서 `agent_id = NULL`인 수동 주문은 여러 개를 허용한다. 자동 결제 생성에는 **같은 에이전트에 두 번째 결제 행을 거부하는 애플리케이션 가드**도 함께 둔다.
- `ux_payment_agent`가 에이전트당 결제 하나, `ux_order_listing`이 매물당 주문 하나, `ux_order_payment`가 결제당 주문 하나를 보장한다. 이 세 제약이 이중 승인·이중 판매·중복 주문의 마지막 방어선이다.
- `ux_payment_institution_tx`와 `ux_payment_provider_request`는 마커 커밋 전 NULL을 허용하고, 값이 생기면 재사용을 금지한다.
- `payment.idempotency_key`는 **내부 파생 식별자이며 원문 HTTP 헤더 값이 아니다.** 전체 스코프 튜플에서 파생하거나 `idempotency_record.id`를 참조한다(본 ERD는 **FK 제약 없는 논리 참조** 방식을 택한다 — §4.4). 클라이언트가 보낸 원문 키는 오직 `ux_idempotency_scope` 범위 안에서만 유일하다.
- `resource_scope_key`는 항상 non-null이다. 기존 리소스에는 `<resource-type>:<id>`, 생성 결과가 존재하기 전에는 `CREATE:<정규 라우트 템플릿>`(예: `CREATE:/api/automatic-purchases`)이다. 따라서 결제수단·연결계좌·에이전트·매물 구매·제안 구매의 POST 요청도 ID가 배정되기 전에 보호된다. `method`와 `route_template`에는 원문 파라미터 경로가 아니라 정규 값을 저장한다.
- 정산은 주문과 1:1이다. 환불은 결제와 1:1(`ux_refund_payment`)이며 `refund.order_id`는 승인 보상 환불(주문 부재)에서만 NULL이므로, MySQL의 다중 NULL 유니크 의미 아래에서 `ux_refund_order`는 여전히 "주문당 환불 최대 하나"를 강제한다.
- `refund.linked_account_id`는 구매자 인증 계좌를 가리키며 구매자가 계좌를 연결할 때까지 NULL이다. 외부 이체에는 non-null이 필수다.
- 정산의 `provider_request_id`와 현재 유효한 시도의 기관거래고유번호는 non-null이다(재시도 시 두 값을 새 시도 값으로 갱신하는 규칙은 §3.12). 환불의 두 값은 첫 이체 시도 직전 커밋되는 마커 트랜잭션에서 배정되며 그 시점부터 non-null이다. 모두 존재할 때 유일하다. **조회 봉투의 새 ID는 원래 값을 덮어쓰지 않고 별도 `financial_operation` 행으로 기록한다.**

### 4.3 추가 인덱스

동결된 목록 외에 각 컬럼 카탈로그가 명시한 인덱스를 함께 만든다. 요구사항을 새로 만들지 않고 위 규칙의 조회 경로만 지원한다.

| 인덱스 | 정의 | 지원하는 요구사항 |
|---|---|---|
| `ix_payment_method_open` | `payment (payment_method_id, status)` | AP-PAY-002의 직렬화 불변식(같은 결제수단에 `REQUESTED`/`UNKNOWN`이 있으면 승인 지연) |
| `ix_agent_expiry` | `agent (status, expires_at)` | AP-REC-003 만료 스케줄러가 `ACTIVE`만 골라내고 `PAYMENT_PENDING`은 건드리지 않음 |
| `ix_agent_payment_method` | `agent (payment_method_id, status)` | AP-REG-008 해지 시 종료 대상 `ACTIVE` 에이전트 탐색 |
| `ix_payment_method_revocation` | `payment_method (revocation_requested_at)` | AP-REG-008 지연 해지의 재시작 후 이어받기 |
| `ix_listing_match` | `listing (session_id, status, deleted_at, quantity)` | AP-MATCH-004 SQL 후보 선별. 모든 읽기 경로가 `deleted_at IS NULL`을 함께 보므로 상태 바로 뒤에 넣는다(§3.6) |
| `ix_listing_reservation` | `listing (status, reserved_until)` | AP-MATCH-001 예약 만료 트리거 |
| `ix_dutch_started` | `listing_dutch (started_at)` | AP-MATCH-001 더치 하락 경계 판정 |
| `ix_order_autoconfirm` | `` `order` (status, created_at) `` | AP-ORDER-003 자동확정 후보 스캔 |
| `ix_settlement_recovery` | `settlement (status, updated_at)` | AP-ORDER-008 정산 복구 스캔 |
| `ix_refund_recovery` | `refund (status, updated_at)` | AP-ORDER-008 환불 복구 스캔 |
| `ix_fin_op_owner` | `financial_operation (owner_type, owner_id, created_at)` | 소유 리소스의 작업 이력 조회 |
| `ix_fin_op_parent` | `financial_operation (parent_operation_id)` | 원 작업의 자식 조회·재시도 추적 |
| `ix_fin_op_status` | `financial_operation (status, updated_at)` | `PREPARED`/`STARTED`/`UNKNOWN` 잔여 작업 복구 |
| `ix_user_suspension` | `user (seller_status, sell_suspended_until)` | AP-ORDER-006 임시 정지 만료 처리 |
| `ux_seller_violation_dispute` | `seller_violation (dispute_id)` | 한 분쟁이 제재를 두 번 만들지 못하게 함 |
| `ux_seller_violation_sequence` | `seller_violation (seller_id, sequence_no)` | 누적 횟수의 중복 부여 방지 |
| `ux_session_performance_starts` | `performance_session (performance_id, starts_at)` | 회차 "없으면 생성, 있으면 재사용" |
| `ux_linked_account_user_no` | `linked_account (user_id, account_no)` | 같은 계좌 중복 연결 방지 |
| `ux_payment_method_service_name` | `payment_method (subscription_service_name)` | AP-REG-008 등록 응답 유실 복구의 상관 키 |
| `ix_idempotency_created` | `idempotency_record (created_at)` | 보관 기간 경과분 정리 |
| `ix_phone_verification_user` | `phone_verification (user_id, created_at)` | ACC-PHONE-002 최근 발급 코드 조회 |
| `ix_sync_run_started` | `performance_sync_run (started_at)` | PERF-BATCH-006 적재 이력 최신순 조회 |
| `ix_chat_room_buyer` | `chat_room (buyer_id, updated_at)` | OFFER-CHAT-002 구매자 방 목록 |
| `ix_chat_message_room` | `chat_message (room_id, created_at, id)` | OFFER-CHAT-005 방 메시지 페이지네이션과 안 읽은 수 계산 |
| `ix_chat_message_image_message` | `chat_message_image (message_id)` | OFFER-CHAT-006 메시지의 이미지 조회 |
| `ix_review_seller` | `review (seller_id, created_at, id)` | ACC-REV-005 공개 프로필의 판매자 리뷰 목록 |

### 4.4 외래키와 삭제 정책

거래·금융 데이터는 삭제하지 않는다. 모든 외래키는 기본 동작인 `RESTRICT`를 쓰고 `CASCADE` 삭제를 두지 않는다. 예외는 `listing_dutch`(`listing_id`)와 `dispute_evidence`(`dispute_id`)로, 부모가 삭제될 수 있는 경로가 없으므로 실질적으로 동일하다. `financial_operation`의 소유 참조는 다형이므로 FK가 없고(§1), `notification.ref_id`와 `price_offer.room_id`는 논리 참조다. `chat_room`의 두 `last_read_message_id`도 논리 참조다 — `chat_room` → `chat_message` → `chat_room`의 순환 FK를 만들지 않기 위해서다(§3.22).

`listing`을 물리적으로 삭제하는 경로는 존재하지 않는다. `price_offer`·`chat_room`이 `listing_id`를 `RESTRICT`로 참조하므로 물리 삭제는 애초에 불가능하고, 판매자의 매물 비활성은 `listing.deleted_at`에 시각을 쓰는 소프트 삭제다(§3.6, `LIST-STATE-003`).

`payment.idempotency_key`가 FK 없는 논리 참조인 이유는 다형 참조가 아니라 **보관 기간 경과분 정리(purge)** 다. `idempotency_record`는 `ix_idempotency_created`로 보관 기간이 지난 행을 주기적으로 삭제하는 유일한 테이블인데, FK를 걸면 `RESTRICT`가 참조된 행의 삭제를 영구히 막아 정리가 성립하지 않는다. 멱등 레코드가 사라진 뒤에도 결제 행은 `idempotency_key`와 `request_fingerprint`만으로 같은 요청을 판별할 수 있다(§3.9).

### 4.5 애플리케이션이 강제하는 불변식

DB 제약으로 표현하지 않고 애플리케이션에서 검증하는 규칙이다. 6주 데모에서 CHECK 제약과 트리거를 늘리지 않기 위한 선택이며, 모두 단위 테스트 대상이다.

| 불변식 | 근거 |
|---|---|
| `listing.price <= listing.face_value`, `listing_dutch.start_price <= listing.face_value` | 정가 초과 판매 금지 |
| `RESERVED`는 `floor`·`row_no`·`seat_numbers` 필수, `STANDING`은 `entry_no` 필수이고 배열 길이 = `quantity` | 설계 §6·§7.1 |
| `seller_attested_adjacent = TRUE`는 `seat_type = 'RESERVED' AND quantity >= 2` | 연석 보증 범위 |
| `agent.adjacent_only = TRUE`는 `seat_type = 'RESERVED' AND quantity >= 2` | AP-MATCH-005 |
| `agent.max_front_number`는 `seat_type`이 non-null일 때만 입력 가능 | 설계 §7.2 |
| `agent.expires_at <= min(now + 24h, 마지막 회차 시작시각)` | AP-REG-003 |
| `shipping_fee = 3000`은 `delivery_method = 'SHIPPING'`일 때만, 그 외 0 | 고정 배송비 |
| `total_amount = unit_price × quantity + shipping_fee` (`order`는 `price` 기준) | 금액 스냅샷 |
| `payment.total_amount >= 2` (자동구매 승인 금액) | 단가는 1,000원 단위이고 `quantity >= 1`이므로 자명하지만, AP-PAY-002 대사 축의 **1원 항목 제외 규칙이 이 하한에 의존**하므로 명시한다. 이 불변식이 깨지면 제공자 자체 월 청구(정확히 1원)와 GETIT 승인이 금액으로 구분되지 않는다 |
| 에이전트 참조 결제수단은 `status = 'ACTIVE' AND subscription_id IS NOT NULL AND revocation_requested_at IS NULL` | §3.5 선택 가능 불변식 |
| 같은 `payment_method_id`에 `REQUESTED`/`UNKNOWN` 결제가 있으면 새 승인 호출을 지연 | AP-PAY-002 대사 축 직렬화 |
| 같은 에이전트에 두 번째 결제 행 생성 거부 | `ux_payment_agent`의 애플리케이션 가드 |
| 이체 실행 전 `settlement.linked_account_id`·`refund.linked_account_id`는 non-null | AP-ORDER-004·AP-ORDER-007 |
| `refund.cause = 'APPROVAL_COMPENSATION'`일 때만 `order_id IS NULL` | AP-PAY-008 |
| 주문당 `OPEN` 분쟁은 하나, 분쟁당 증빙 최대 3장·장당 5MB | 설계 §11.3 |
| `dispute.status = 'RESOLVED'`면 `resolution`·`resolved_by`·`resolved_at`이 non-null | 판정 감사 |
| `sell_suspended_until`은 `seller_status = 'TEMPORARILY_SUSPENDED'`일 때만 non-null | 요구사항 §3.2 |

---

## 5. 상태 전이

전이표에 없는 전이는 존재하지 않는다. 모든 행의 "불변식"은 전이 직전에 검사하며, 실패하면 상태를 바꾸지 않고 거부한다(API 경로는 HTTP 409 상태 충돌).

### 5.1 `listing.status`

| From | To | 주체 | 전이 전 검사 불변식 |
|---|---|---|---|
| (신규) | `AVAILABLE` | 판매자 / 매물 등록 서비스 | `seller_status`가 신규 등록 허용, `price <= face_value`, 좌석·거래방식 필수값 충족 |
| `AVAILABLE` | `RESERVED` | 판매자(가격제안 수락) | 매물 행 `FOR UPDATE` 보유, 제안이 `PENDING`, `reserved_buyer_id`·`reserved_until` 기록 |
| `RESERVED` | `AVAILABLE` | 예약 만료 스케줄러 / 구매자 철회 | `reserved_until` 경과 또는 제안 철회. 복귀 직후 매칭 재실행 |
| `RESERVED` | `PAYMENT_PENDING` | 예약 구매자(제안가 결제) | 매물 행 잠금 보유, `reserved_buyer_id` 일치, `reserved_until` 미경과 |
| `AVAILABLE` | `PAYMENT_PENDING` | 매칭 서비스 / 수동 구매 | 매물 행 잠금 보유. 자동 매칭은 `agent ACTIVE → PAYMENT_PENDING` 조건부 갱신이 1행일 때만 계속한다 |
| `PAYMENT_PENDING` | `SOLD` | 결제 결과 서비스 / 관리자 대사 | 같은 트랜잭션에서 `payment SUCCEEDED` + `order PAID` |
| `PAYMENT_PENDING` | `AVAILABLE` | 결제 결과 서비스 / 보상 환불 복구 | `payment FAILED`, 또는 확정 불가 승인 건의 보상 환불이 `SUCCEEDED` |
| `AVAILABLE` | `SUSPENDED_BY_POLICY` | 제재 서비스(관리자 `BUYER_WON` 판정 트랜잭션) | 판매자 위반 확정. `PAYMENT_PENDING`·`SOLD`·진행 중 주문은 건드리지 않는다 |
| `SUSPENDED_BY_POLICY` | `AVAILABLE` | 판매자(수동 재활성화) | `seller_status = 'ACTIVE'`(임시 정지 종료). 자동 재판매는 없고 복귀 직후 매칭 재실행 |

`payment`가 `UNKNOWN` 또는 `REVIEW_REQUIRED`인 동안 매물은 `PAYMENT_PENDING`에 머문다. 이는 전이가 아니라 전이의 부재이며 매물 재판매를 차단한다(AP-PAY-005·AP-PAY-007).

**판매자의 매물 비활성과 회차 경과 비활성은 이 표에 행을 더하지 않는다.** 둘 다 `listing.status`를 바꾸지 않고 `listing.deleted_at`에 시각을 쓰는 소프트 삭제이기 때문이다(§3.6, `LIST-STATE-003`·`LIST-STATE-008`). `SUSPENDED_BY_POLICY`는 위 표대로 제재 서비스만 기록한다. 재활성화(`SUSPENDED_BY_POLICY → AVAILABLE`)는 같은 트랜잭션에서 `deleted_at`도 NULL로 되돌린다.

### 5.2 `agent.status`

| From | To | 주체 | 전이 전 검사 불변식 |
|---|---|---|---|
| (신규) | `ACTIVE` | 구매자 / API | 본인 소유 결제수단이 `ACTIVE`이고 `subscription_id` non-null이며 `revocation_requested_at IS NULL`, 필수 조건 5종 충족, `expires_at` 두 상한 이내. `version = 0` |
| `ACTIVE` | `ACTIVE` | 구매자(수정·연장) | `version` 일치, `status = 'ACTIVE'`. `created_at`을 현재로 갱신하고 `version`을 1 증가 |
| `ACTIVE` | `PAYMENT_PENDING` | 매칭 서비스 | 매물 행 잠금 보유 상태에서 조건부 `UPDATE ... WHERE status = 'ACTIVE'`가 1행. 0행이면 후보를 건너뛴다 |
| `PAYMENT_PENDING` | `DONE` | 결제 결과 서비스 / 관리자 대사 | 같은 트랜잭션에서 `payment SUCCEEDED` + `order PAID` + `listing SOLD` |
| `PAYMENT_PENDING` | `PAYMENT_FAILED` | 결제 결과 서비스 / 관리자 대사 | `payment FAILED`가 확정. 다른 카드로 재시도하지 않고 다음 후보 매칭을 실행한다 |
| `PAYMENT_PENDING` | `PAYMENT_FAILED` | 보상 환불 복구 서비스 | 승인 후 확정 불가로 보상 환불이 `SUCCEEDED`가 되어 `payment CANCELLED`-상쇄가 확정된 시점. `listing PAYMENT_PENDING → AVAILABLE`과 같은 트랜잭션이며, 이 전이가 없으면 에이전트가 영원히 `PAYMENT_PENDING`에 갇힌다(AP-PAY-008) |
| `ACTIVE` | `CANCELLED` | 구매자 | `version` 일치, `status = 'ACTIVE'` |
| `ACTIVE` | `EXPIRED` | 만료 스케줄러 | `min(expires_at, 마지막 회차 시작시각)` 경과 **그리고** `status = 'ACTIVE'`. `PAYMENT_PENDING`은 건드리지 않는다 |
| `ACTIVE` | `PAYMENT_METHOD_INVALID` | 결제수단 해지 서비스 | **소유자의 해지 요청이 수락된 시점**(`DELETE /api/payment-methods/{id}`의 첫 트랜잭션)에 전이한다. 제공자 `SUBSCRIPTION_CANCEL` 확정 이전이며, 지연 해지 여부와도 무관하다 |

`ACTIVE → PAYMENT_METHOD_INVALID`의 기준 시각은 **해지 요청 수락 시각**이지 제공자 해지 확정 시각이 아니다. 해지 요청을 받은 트랜잭션에서 참조 `ACTIVE` 에이전트를 먼저 종료하고, 제공자 해지는 그 뒤에 이어진다(API §부수 효과와 순서, SEQ-12). `PAYMENT_PENDING` 에이전트가 있는 결제수단의 해지는 `revocation_requested_at`만 기록하고 지연한다. 결제가 확정되어 에이전트가 `DONE` 또는 `PAYMENT_FAILED`로 종결한 뒤 해지를 마무리한다. **보상 환불로 종결하는 경로도 같은 트리거를 만족시킨다** — 위 표의 `보상 환불 복구 서비스` 행이 에이전트를 `PAYMENT_FAILED`로 종결하므로, 확정 불가 승인 건 때문에 지연된 해지도 그 시점에 마무리된다. 종결 상태(`DONE`·`PAYMENT_FAILED`·`PAYMENT_METHOD_INVALID`·`CANCELLED`·`EXPIRED`)에서 나가는 전이는 없다. 같은 조건의 재사용은 새 `id`·`created_at`·`version = 0`의 새 행이다(AP-REG-007).

### 5.3 `payment.status`

| From | To | 주체 | 전이 전 검사 불변식 |
|---|---|---|---|
| (신규) | `REQUESTED` | 매칭 서비스 / 수동·제안 결제 서비스 | 선점 트랜잭션에서 `listing`이 `PAYMENT_PENDING`, 자동구매(`agent_id` non-null)면 `agent`도 함께 `PAYMENT_PENDING`(수동·제안 결제는 `agent_id`가 NULL이므로 에이전트 전이가 없다), 단가·매수·거래방식·배송비·총액 스냅샷 저장 |
| `REQUESTED` | `SUCCEEDED` | 결제 결과 서비스 | 제공자 응답이 명확한 성공, 마커(`provider_request_started_at`) 존재. `order PAID`·`listing SOLD`·`agent DONE`과 원자적 |
| `REQUESTED` | `FAILED` | 결제 결과 서비스 | 제공자 응답이 명확한 거절. **판정 기준은 API §4.3 분류표가 정본이며, 거기 열거된 업무 거절 코드에 정확히 들어맞는 응답만 이 전이를 쓴다.** 그 밖의 모든 응답은 `UNKNOWN`이다(기본값이 `UNKNOWN`인 이유는 이 전이가 `listing AVAILABLE`·`agent PAYMENT_FAILED`와 원자적이어서 되돌릴 수 없기 때문이다) |
| `REQUESTED` | `UNKNOWN` | 결제 결과 서비스 | 타임아웃·응답 유실·형식 오류. `unknown_since` 기록, `listing`·`agent`는 `PAYMENT_PENDING` 유지 |
| `UNKNOWN` | `SUCCEEDED` | 대사 스케줄러 | 이력 조회에서 (구독, 결제일, 금액) 건수가 `history_count_snapshot`보다 증가. 승인 재호출 0회 |
| `UNKNOWN` | `FAILED` | 대사 스케줄러 | 이력 조회에서 같은 축의 실패가 확정되고 건수 증가 없음 |
| `UNKNOWN` | `REVIEW_REQUIRED` | 대사 스케줄러 | `unknown_since`로부터 120초 경과, 5·15·30·60·120초 조회로도 판별 불가. **`listing`·`agent`는 `PAYMENT_PENDING` 유지하고 재승인하지 않는다** |
| `REVIEW_REQUIRED` | `SUCCEEDED` | 관리자 | 이력 근거로 성공 확정. 결과는 `REQUESTED → SUCCEEDED`와 동일하게 기록 |
| `REVIEW_REQUIRED` | `FAILED` | 관리자 | 이력 근거로 실패 확정. 결과는 `REQUESTED → FAILED`와 동일하게 기록 |
| `SUCCEEDED` | `CANCELLED` | 환불 서비스 | 같은 트랜잭션에서 `refund SUCCEEDED`. **환불 완료로 결제가 상쇄되었다는 뜻이며 카드 거래 취소를 의미하지 않는다** |

관리자 전용 상태를 새로 만들지 않는다. `REVIEW_REQUIRED`의 해소는 정상 성공·실패 전이뿐이다(AP-REC-001).

### 5.4 `` `order`.status ``

| From | To | 주체 | 전이 전 검사 불변식 |
|---|---|---|---|
| (신규) | `PAID` | 결제 결과 서비스 | `payment SUCCEEDED`, `ux_order_payment`·`ux_order_listing`·`ux_order_agent` 통과 |
| `PAID` | `TICKET_SENT` | 판매자 | `version` 일치. 이행 표시일 뿐 구매확정이 아니다 |
| `PAID`, `TICKET_SENT` | `CONFIRMED` | 구매자(구매확정) | `version` 일치, 분쟁 없음. 같은 트랜잭션에서 `settlement REQUESTED` 생성 |
| `PAID`, `TICKET_SENT` | `CONFIRMED` | 자동확정 스케줄러 | 회차 `starts_at + 24h` 경과, `DISPUTED` 아님. 같은 트랜잭션에서 `settlement REQUESTED` 생성 |
| `PAID` | `REFUND_PENDING` | 판매자(취소) | `status = 'PAID'`(티켓 전송 전), `version` 일치. `refund REQUESTED`(`cause = SELLER_CANCEL`)를 같은 트랜잭션에서 생성 |
| `PAID`, `TICKET_SENT` | `DISPUTED` | 구매자(분쟁 제기) | 자동확정 이전, 고정 사유 1개·필수 설명·증빙 제출. 자동확정과 정산을 중단한다 |
| `DISPUTED` | `REFUND_PENDING` | 관리자(`BUYER_WON`) | 판정 트랜잭션에서 `refund REQUESTED`(`cause = DISPUTE_BUYER_WON`)와 `seller_violation`·제재를 함께 기록 |
| `DISPUTED` | `CONFIRMED` | 관리자(`SELLER_WON`) | 판정 트랜잭션에서 `settlement REQUESTED` 생성 |
| `REFUND_PENDING` | `CANCELLED` | 환불 서비스 | `refund SUCCEEDED` **그리고** `refund.cause = 'SELLER_CANCEL'`. 같은 트랜잭션에서 `payment CANCELLED` |
| `REFUND_PENDING` | `REFUNDED` | 환불 서비스 | `refund SUCCEEDED` **그리고** `refund.cause = 'DISPUTE_BUYER_WON'`. 같은 트랜잭션에서 `payment CANCELLED` |

`CONFIRMED`·`CANCELLED`·`REFUNDED`는 종결이며 자동확정 후에는 분쟁·환불을 허용하지 않는다. 구매자의 단순 변심 취소는 기능 자체가 없다.

### 5.5 `settlement.status`

| From | To | 주체 | 전이 전 검사 불변식 |
|---|---|---|---|
| (신규) | `REQUESTED` | 구매확정·자동확정·`SELLER_WON` 트랜잭션 | `order CONFIRMED`와 원자적, `amount = order.total_amount`, `provider_request_id`·`institution_tx_id` 배정 |
| `REQUESTED` | `SUCCEEDED` | 정산 이체 서비스 | `linked_account.verified_at` non-null 상태에서 실행한 이체가 명확히 성공 |
| `REQUESTED` | `FAILED` | 정산 이체 서비스 | 명확한 실패. `order CONFIRMED`는 되돌리지 않는다. 원인은 두 갈래다 — **플랫폼측**(`A1014` 잔액 부족, `A1016`/`A1017` 이체 한도 초과)과 **상대 계좌측**(`A1003` 계좌번호 등) |
| `REQUESTED` | `UNKNOWN` | 정산 이체 서비스 | 응답 유실·타임아웃. 마커가 있으므로 두 번째 이체를 발행하지 않는다 |
| `UNKNOWN` | `SUCCEEDED`, `FAILED` | 정산 복구 서비스 | 플랫폼 계좌 거래 내역 기간 조회에서 `provider_request_id` 요약으로 원거래 판별 |
| `UNKNOWN` | `REVIEW_REQUIRED` | 정산 복구 서비스 | 반복 조회로도 판별 불가. 이체 재발행 0회 |
| `REVIEW_REQUIRED` | `SUCCEEDED`, `FAILED` | 관리자 | 거래 내역 근거로 확정 |
| `FAILED` | `REQUESTED` | 판매자(계좌 수정 후 재시도) | **상대 계좌측 원인**에만 해당. 새 `PREPARED` `financial_operation`(부모 = 실패한 원 작업)과 새 기관거래고유번호로 마커를 커밋하고 행의 마커 3개 컬럼을 갱신. **원래의 실패 작업은 재전송하지 않는다** |
| `FAILED` | `REQUESTED` | 정산·환불 복구 서비스 | **플랫폼측 원인**(`A1014`·`A1016`·`A1017`)의 자동 재시도. `ix_settlement_recovery`로 `FAILED`를 스캔하고 지수 백오프를 둔 뒤, 위와 같은 규칙(새 `PREPARED` `ACCOUNT_TRANSFER`, 부모 = 실패한 원 작업, 새 기관거래고유번호)으로만 재시도한다. 상대방 개입이 필요 없는 실패에 재시도 주체가 없으면 정산이 영구히 멈추기 때문이다. **자동 재시도는 최대 5회다** |
| `FAILED` | `REVIEW_REQUIRED` | 정산·환불 복구 서비스 | 플랫폼측 원인의 자동 재시도가 **연속 5회 실패해 한도에 도달**했을 때. 무한 재시도 대신 관리자 대사 경로로 에스컬레이션하며, 이후 해소는 `REVIEW_REQUIRED → SUCCEEDED\|FAILED`(엔드포인트 25)뿐이다. 상대 계좌측 원인의 `FAILED`는 이 전이를 쓰지 않고 판매자의 계좌 수정을 기다린다 |

### 5.6 `refund.status`

| From | To | 주체 | 전이 전 검사 불변식 |
|---|---|---|---|
| (신규) | `REQUESTED` | 판매자 취소·`BUYER_WON` 판정·승인 보상 복구 | `order REFUND_PENDING`과 원자적(보상 환불은 주문 없음), `amount = payment.total_amount`, `cause` 확정 |
| `REQUESTED` | `REQUESTED` | 환불 서비스(보류 유지) | `linked_account_id`가 NULL이면 이체하지 않고 계좌 연결을 안내한다. 1원 인증 완료 즉시 이체를 실행한다 |
| `REQUESTED` | `SUCCEEDED` | 환불 이체 서비스 | 마커 커밋 후 실행한 이체가 명확히 성공. 같은 트랜잭션에서 `payment CANCELLED`와 `order CANCELLED`/`REFUNDED`(보상 환불은 `listing AVAILABLE`) |
| `REQUESTED` | `FAILED` | 환불 이체 서비스 | 명확한 실패. 주문은 `REFUND_PENDING`에 머문다. 원인은 **플랫폼측**(`A1014`·`A1016`·`A1017`)과 **상대 계좌측**(`A1003` 등) 두 갈래다 |
| `REQUESTED` | `UNKNOWN` | 환불 이체 서비스 | 응답 유실·타임아웃. 두 번째 이체를 발행하지 않는다 |
| `UNKNOWN` | `SUCCEEDED`, `FAILED` | 환불 복구 서비스 | 거래 내역 조회에서 `provider_request_id` 요약으로 원거래 판별 |
| `UNKNOWN` | `REVIEW_REQUIRED` | 환불 복구 서비스 | 반복 조회로도 판별 불가 |
| `REVIEW_REQUIRED` | `SUCCEEDED`, `FAILED` | 관리자 | 거래 내역 근거로 확정 |
| `FAILED` | `REQUESTED` | 구매자(계좌 수정 후) | **상대 계좌측 원인**에만 해당. 새 `PREPARED` `financial_operation`과 새 기관거래고유번호로 마커를 커밋. 원 실패 작업은 재전송하지 않는다 |
| `FAILED` | `REQUESTED` | 정산·환불 복구 서비스 | **플랫폼측 원인**(`A1014`·`A1016`·`A1017`)의 자동 재시도. `ix_refund_recovery`로 `FAILED`를 스캔하고 지수 백오프 후 새 `PREPARED` `ACCOUNT_TRANSFER`(부모 = 실패한 원 작업, 새 기관거래고유번호)로만 재시도한다. 원 실패 작업은 재전송하지 않는다. **자동 재시도는 최대 5회다** |
| `FAILED` | `REVIEW_REQUIRED` | 정산·환불 복구 서비스 | 플랫폼측 원인의 자동 재시도가 **연속 5회 실패해 한도에 도달**했을 때. 관리자 대사 경로(엔드포인트 26)로 에스컬레이션한다. 상대 계좌측 원인의 `FAILED`는 이 전이를 쓰지 않고 구매자의 계좌 연결을 기다린다 |

환불의 어떤 전이도 카드 결제 취소 API를 호출하지 않는다.

### 5.7 `payment_method.status`

| From | To | 주체 | 전이 전 검사 불변식 |
|---|---|---|---|
| (신규) | `ACTIVE` | 구매자 / 결제수단 등록 서비스 | **등록 트랜잭션에서 `subscription_id` NULL 상태로 행을 만든다.** `SUBSCRIPTION_REGISTER` 마커의 `owner_id`가 가리킬 행이 먼저 있어야 하므로 등록 성공을 조건으로 삼지 않는다. `version = 0` |
| `ACTIVE` | `ACTIVE` | 결제수단 등록 서비스 | 등록 성공(또는 고유 서비스명 목록 조회로 복구)으로 `subscription_service_id`와 `subscription_id` 확정. 이 갱신 이후에만 에이전트가 선택할 수 있다 |
| `ACTIVE` | `ACTIVE` | 구매자(수정) | `version` 일치. `SUBSCRIPTION_UPDATE` 마커 커밋 후 호출 |
| `ACTIVE` | `REVOKED` | 구매자(해지) / 해지 마무리 작업 | `version` 일치, `SUBSCRIPTION_CANCEL` 성공 또는 `E4037`(이미 해지) 확인. **참조하는 `PAYMENT_PENDING` 에이전트가 없어야 하며**, 있으면 `revocation_requested_at`만 기록하고 결제 확정 후 마무리한다 |
| `ACTIVE` | `REVOKED` | 결제수단 등록 서비스 | 등록이 명확히 실패한 경우 `subscription_id` NULL 상태 그대로 `REVOKED`로 남겨 감사 흔적을 유지한다 |

**등록 확정 전 창구간(window)**: 행은 `status = 'ACTIVE'`이지만 `subscription_id`가 아직 NULL인 구간이 등록 트랜잭션 커밋부터 등록 결과 확정까지 존재한다. 이 구간의 결제수단은 **선택 불가**다. 선택 가능 조건은 `status = 'ACTIVE' AND subscription_id IS NOT NULL AND revocation_requested_at IS NULL`이며(§3.5), `status`만으로 판단하는 구현은 이 명세를 위반한다. 창구간이 실패로 끝나면 같은 행이 `REVOKED`가 되고, 성공으로 끝나면 `subscription_id`가 채워져 선택 가능해진다. 요구사항 §3에 없는 중간 상태를 만들지 않기 위한 선택이다.

`REVOKED`에서 나가는 전이는 없다. 재등록은 새 행이다.

### 5.8 `financial_operation.status`

| From | To | 주체 | 전이 전 검사 불변식 |
|---|---|---|---|
| (신규) | `PREPARED` | 금융망 연동 서비스 | 외부 호출 전에 `provider_request_id`·`institution_tx_id`(새 채번)·소유 정보를 커밋. 원 mutation은 `parent_operation_id` NULL, 조회·재시도는 non-null |
| `PREPARED` | `STARTED` | 금융망 연동 서비스 | `request_started_at`을 커밋한 직후에만 외부 호출을 발행한다. **원 mutation을 발행할 수 있는 상태는 `PREPARED`뿐이다** |
| `STARTED` | `SUCCEEDED` | 금융망 연동 서비스 | 명확한 성공 응답 |
| `STARTED` | `FAILED` | 금융망 연동 서비스 | 명확한 실패 응답 |
| `STARTED` | `UNKNOWN` | 금융망 연동 서비스 | 타임아웃·응답 유실·형식 오류 |
| `UNKNOWN` | `SUCCEEDED`, `FAILED` | 복구 서비스 | 자식 `HISTORY_LOOKUP` 작업의 결과로 판별. mutation 재전송 0회 |
| `UNKNOWN` | `REVIEW_REQUIRED` | 복구 서비스 | 반복 조회로도 판별 불가 |
| `REVIEW_REQUIRED` | `SUCCEEDED`, `FAILED` | 관리자 | 제공자 이력·거래 내역 근거로 확정 |

`STARTED` 이후 이 작업으로 할 수 있는 일은 **자식 작업 생성뿐**이다. 자식은 조회(`HISTORY_LOOKUP`), 소유 워크플로가 허용하는 멱등 취소 재호출(새 `PREPARED` `SUBSCRIPTION_CANCEL`), 그리고 명확히 `FAILED`로 확정된 정산·환불 이체의 재시도(새 `PREPARED` `ACCOUNT_TRANSFER`)다. 세 경우 모두 원 작업을 `parent_operation_id`로 참조하고 새 기관거래고유번호와 자체 시작 마커를 쓴다. 원 작업은 어떤 경우에도 재전송하지 않는다.

### 5.9 `user.seller_status`

| From | To | 주체 | 전이 전 검사 불변식 |
|---|---|---|---|
| `ACTIVE` | `TEMPORARILY_SUSPENDED` | 관리자 `BUYER_WON` 판정 트랜잭션 | 새 `seller_violation.sequence_no`가 1 또는 2. `sell_suspended_until = now + 7일`(1회) 또는 `+ 30일`(2회). `AVAILABLE` 매물을 `SUSPENDED_BY_POLICY`로 전환 |
| `TEMPORARILY_SUSPENDED` | `TEMPORARILY_SUSPENDED` | 관리자 `BUYER_WON` 판정 트랜잭션 | `sequence_no = 2`. `sell_suspended_until`을 30일 기준으로 갱신 |
| `TEMPORARILY_SUSPENDED` | `ACTIVE` | 정지 만료 스케줄러 | `sell_suspended_until` 경과. `sell_suspended_until`을 NULL로 되돌리고 **매물은 자동 재활성화하지 않는다** |
| `ACTIVE`, `TEMPORARILY_SUSPENDED` | `PERMANENTLY_SUSPENDED` | 관리자 `BUYER_WON` 판정 트랜잭션 | `sequence_no >= 3`. `sell_suspended_until`은 NULL |

판매 제한 중에도 구매, 기존 주문 이행, 채팅, 분쟁 대응은 가능하다. 신규 매물 등록과 기존 매물 활성화만 막는다. `PERMANENTLY_SUSPENDED`에서 나가는 전이는 없다.

---

## 6. 요구사항 추적

동결된 45개 ID가 이 ERD의 어디에 실리는지 요약한다. ID의 규범 문장은 요구사항 정의서가 원본이다.

| 요구사항 | 지지하는 엔터티·컬럼·제약 |
|---|---|
| AP-REG-001 ~ AP-REG-007 | `agent`(조건 컬럼 전체, `status`, `version`, `created_at`, `expires_at`), `payment_method.status`·`subscription_id`, `ix_agent_expiry`, §4.5의 등록 검증 불변식, §5.2 전이표 |
| AP-REG-008 | `payment_method.revocation_requested_at`·`subscription_service_name`·`subscription_service_id`, `financial_operation`(`SUBSCRIPTION_*`, `parent_operation_id`), `ix_agent_payment_method`, §5.2·§5.7·§5.8 |
| AP-MATCH-001 ~ AP-MATCH-003 | `ix_agent_candidate`, `ix_listing_recovery`, `ix_listing_reservation`, `ix_dutch_started`, `listing.created_at`, `agent.created_at` |
| AP-MATCH-004 ~ AP-MATCH-007 | `agent`의 타입 컬럼과 세 JSON 배열, `listing`의 좌석·거래방식·`seller_attested_adjacent`, `user.trust_score`, `ix_listing_match` |
| AP-MATCH-008 | `listing.status`(행 잠금 대상), `agent.status` 조건부 갱신, `ux_order_listing`, §5.1·§5.2 |
| AP-MATCH-009 | `listing_dutch`(계산 파라미터), `payment.unit_price`·`total_amount`, `` `order`.price `` |
| AP-PAY-001 | `payment`(`status = REQUESTED`, 금액 스냅샷 4종), `listing`·`agent`의 `PAYMENT_PENDING` |
| AP-PAY-002 | `payment.provider_request_id`·`institution_tx_id`·`provider_request_started_at`·`provider_pay_date`·`history_count_snapshot`, `financial_operation`(`CARD_AUTHORIZE`), `ix_payment_method_open` |
| AP-PAY-003 ~ AP-PAY-007 | `payment.status`·`unknown_since`, `ix_payment_recovery`, §5.1·§5.2·§5.3 전이표 |
| AP-PAY-008 | `refund.order_id` NULL + `payment_id` non-null + `cause = APPROVAL_COMPENSATION`, `ux_refund_payment` |
| AP-PAY-009 | `ux_payment_institution_tx`, `ux_payment_provider_request`, `ux_payment_agent`, `ux_order_payment`, `ux_order_listing`, `ux_order_agent`, `ux_idempotency_scope`, `idempotency_record` 전체 |
| AP-PAY-010 | `payment.payment_method_id`(자동구매)와 `provider_transaction_id`(일반 카드 결제)의 구분, `` `order` ``로의 공통 합류 |
| AP-REC-001 ~ AP-REC-003 | `payment.status`의 `REVIEW_REQUIRED` 해소 전이, `ix_payment_recovery`, `ix_agent_expiry`, `financial_operation.status` |
| AP-NOTIFY-001 ~ AP-NOTIFY-003 | `notification`(`body`의 비밀값 금지, 커밋 안 저장), API 노출 열의 `비노출` 표시 |
| AP-ORDER-001 ~ AP-ORDER-003 | `` `order`.status ``, `performance_session.starts_at`, `ix_order_autoconfirm`, `settlement` 생성 원자성 |
| AP-ORDER-004 | `settlement`(`linked_account_id`, `amount`, 마커 3종), `linked_account.verified_at`, `ix_settlement_recovery` |
| AP-ORDER-005 ~ AP-ORDER-007 | `refund`(`cause`, `linked_account_id`), `ux_refund_order`, `ux_refund_payment`, `seller_violation`, `user.seller_status`·`sell_suspended_until`, `listing.SUSPENDED_BY_POLICY`, §5.4·§5.6·§5.9 |
| AP-ORDER-008 | `settlement`·`refund`의 마커 3종과 유니크 제약, `financial_operation`(`ACCOUNT_TRANSFER`, `HISTORY_LOOKUP`, `parent_operation_id`), §3.12 마커 갱신 규칙 |
| `ACC-*`·`PERF-*`·`LIST-*`·`SRCH-*`·`OFFER-*`·`ESCROW-*` | 이 ERD가 담는 영역 밖 요구사항의 추적성은 각 영역 API 명세의 추적성 절이 정본이다. 이 문서는 그 문서들이 선언한 스키마(§3.1 `user`의 계정 컬럼, §3.2 `seat_grade_parsed`, §3.6 `deleted_at`, §3.17 `mime_type`의 `video/mp4`, §3.20–§3.25)만 받아 적는다 |
| AP-TEST-001 ~ AP-TEST-004 | 검증 대상은 `ux_payment_agent`·`ux_order_listing`·`ux_payment_institution_tx`의 동시성 효과, 마커 컬럼의 재시작 복구, `notification` 행의 커밋 경계 |
