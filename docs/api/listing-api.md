# 매물 API 명세

> 파생 원본: `docs/superpowers/specs/2026-08-25-getit-design.md` (§2.1, §4, §6, §7.1, §9.2, §10)
> 요구사항: `docs/requirements/listing-requirements.md` (동결된 31개 `LIST-*` ID)
> ERD: `docs/erd/getit-erd.md` §3.6 `listing`, §3.7 `listing_dutch`, §5.1 `listing.status`
> 공통 규약: `docs/api/automatic-purchase-api.md` §1 (인증·페이지네이션·`version`·오류 형태)
> 작성일: 2026-08-27 · 상태: 확정. 이 문서의 메서드·경로·필드명·오류코드는 매물 영역의 유일한 정본이다.

## 목차

- [1. 범위와 경계](#1-범위와-경계)
- [2. 정가·가격·더치 계산 공통 규칙](#2-정가가격더치-계산-공통-규칙)
- [3. 매물 엔드포인트](#3-매물-엔드포인트)
  - [POST /api/listings](#post-apilistings)
  - [GET /api/listings/{listingId}](#get-apilistingslistingid)
  - [PATCH /api/listings/{listingId}](#patch-apilistingslistingid)
  - [DELETE /api/listings/{listingId}](#delete-apilistingslistingid)
  - [GET /api/listings/mine](#get-apilistingsmine)
  - [POST /api/listings/{listingId}/reactivate](#post-apilistingslistingidreactivate)
- [4. 내부 트리거 (엔드포인트 없음)](#4-내부-트리거-엔드포인트-없음)
- [5. 추가 결정](#5-추가-결정)
- [6. 요구사항 추적성](#6-요구사항-추적성)

## 1. 범위와 경계

### 1.1 이 문서가 정의하는 것

판매자가 매물을 등록·수정·비활성(소프트 삭제)하는 경로, 누구나 볼 수 있는 매물 상세 조회, 판매자 본인의 매물 목록, 제재로 정지된 매물의 재활성화, 그리고 매물 측 스케줄러 두 개다. 엔드포인트는 정확히 6개다.

### 1.2 다른 문서가 정본인 것

| 주제 | 정본 |
|---|---|
| `POST /api/listings/{listingId}/purchase` (수동 구매) | `docs/api/automatic-purchase-api.md` §4 |
| `POST /api/price-offers/{priceOfferId}/purchase`, 주문·결제·환불 | `docs/api/automatic-purchase-api.md` §4 |
| 매물 검색·필터·정렬·옵션 집계 | `search-api.md` (`SRCH-*`) |
| 공연 적재·회차 확보·좌석등급 정가 파싱 | `performance-catalog-api.md` (`PERF-*`) |
| 가격제안 제출·수락·10분 예약과 `listing.status = RESERVED` | `offer-chat-api.md` (`OFFER-*`) |
| 매칭 알고리즘·후보 선별·우선순위 | `automatic-purchase-api.md` §4 (`AP-MATCH-*`) |
| 판매자 제재 판정·기간·`AVAILABLE → SUSPENDED_BY_POLICY` | `automatic-purchase-api.md` (`AP-ORDER-006`) |
| 배송비 상수(`SHIPPING` 3000, 그 외 0) | `escrow-order-requirements.md` (`ESCROW-AMT-002`) |

### 1.3 공통 규약 요약

- 인증은 `Authorization: Bearer <access-token>`이다. `GET /api/listings/{listingId}`만 공개 읽기이며 토큰 없이 호출할 수 있다.
- 소유 조건을 만족하지 않는 변경 요청은 `403 FORBIDDEN`이다. 매물은 검색·상세가 공개된 리소스여서 존재를 숨길 이유가 없으므로 404로 위장하지 않는다(`escrow-order-requirements.md` §1.2).
- 변경 엔드포인트는 정수 `version`을 요구하고 불일치 시 `409 VERSION_CONFLICT`다. 새 행은 `version = 0`이다.
- 이 문서의 엔드포인트는 외부 금융망을 호출하지 않으므로 `Idempotency-Key`를 요구하지 않는다.
- 시각은 ISO-8601 `+09:00`, 금액은 정수 KRW, JSON은 `camelCase`이며 ERD 컬럼(`snake_case`)과 1:1 대응한다.
- 오류 응답 형태는 `{ "code": ..., "message": ..., "fieldErrors": [] }`다.

### 1.4 공통 오류코드

| HTTP | `code` | 조건 |
|---|---|---|
| 400 | `UNKNOWN_FIELD` | 스키마에 없는 필드. 배송비 필드가 여기 해당한다(`LIST-DELIV-002`) |
| 401 | `UNAUTHENTICATED` | 토큰 없음·무효 |
| 403 | `FORBIDDEN` | 타인 매물에 대한 변경 |
| 404 | `LISTING_NOT_FOUND` | 매물 부재 |
| 409 | `VERSION_CONFLICT` | `version` 불일치 |
| 422 | `VALIDATION_FAILED` | 위 표에 이름이 없는 값 검증 실패 |

---

## 2. 정가·가격·더치 계산 공통 규칙

### 2.1 `face_value`의 두 출처 (`LIST-PRICE-001`, `LIST-PRICE-004`)

`performance`의 `pcseguidance` 파싱 결과 불리언(`PERF-PRICE-003`)이 분기점이다.

| 파싱 결과 | 요청의 `faceValue` | 저장되는 `listing.face_value` |
|---|---|---|
| 성공 | 실려 있어도 **무시**한다. 400도 422도 아니다 | 서버가 좌석등급 정가로 채운다(`PERF-PRICE-004`) |
| 실패 | **필수**. 없으면 422 `FACE_VALUE_REQUIRED` | 판매자 입력값(`PERF-PRICE-005`) |

`faceValue`는 스키마에 있는 필드이므로 파싱 성공 공연에 실어 보내도 400이 아니다. 어느 경로든 저장된 `listing.face_value`는 non-null이며 등록 시점 스냅샷이라 카탈로그의 등급 정가가 나중에 갱신돼도 변하지 않는다. 수정 요청에도 같은 분기가 그대로 적용된다.

### 2.2 가격 눈금과 상한

| 규칙 | 대상 | 위반 시 |
|---|---|---|
| 1,000의 배수이고 1,000 이상 (`LIST-PRICE-006`) | `price`, `dutch.startPrice`, `dutch.floorPrice` | 422 `PRICE_UNIT_INVALID` |
| `price <= faceValue` (`LIST-PRICE-002`) | `NORMAL` | 422 `PRICE_EXCEEDS_FACE_VALUE` |
| `dutch.startPrice <= faceValue` (`LIST-PRICE-003`) | `DUTCH` | 422 `PRICE_EXCEEDS_FACE_VALUE` |
| `0 < floorPrice <= startPrice`, `stepAmount >= 1`, `stepIntervalMin >= 1` (`LIST-REG-006`) | `DUTCH` | 422 `DUTCH_PARAMS_INVALID` |

하락폭(`stepAmount`)에는 1,000원 눈금을 걸지 않는다. 최저가가 1,000원 눈금·1,000원 하한을 지키면 계산 현재가가 그 아래로 내려가지 않으므로 모든 시점의 단가가 1,000원 이상임이 이미 보장된다. 최저가와 계산 현재가는 `face_value`와 비교하지 않는다 — 시작가만 막으면 이후 모든 시점의 가격이 정가 이하임이 수식으로 나온다.

### 2.3 더치 현재가와 할인율 (`LIST-DUTCH-001`, `LIST-DUTCH-002`, `LIST-PRICE-005`)

```
currentUnitPrice = max(floor_price,
                       start_price - step_amount × ⌊(now - started_at) / step_interval_min⌋)
discountRate     = ⌊(face_value - currentUnitPrice) × 100 / face_value⌋
```

- 두 값 모두 **응답 조립 시점에 계산하는 파생값이며 저장 컬럼이 아니다.** 매물 조회는 `listing`·`listing_dutch`에 어떤 UPDATE도 발생시키지 않고, 더치 가격 변동 이력 테이블도 존재하지 않는다. 시작가·하락폭·간격·시작시각 네 값이 곧 이력이다.
- `NORMAL` 매물의 `currentUnitPrice`는 `listing.price`다.
- `discountRate`는 정수 퍼센트로 **버림**한다. 132,000 → 105,000의 실제 비율은 20.45%지만 20으로 표기한다. 반올림하면 표시 할인율이 실제 할인율을 넘어 구매자가 받는 혜택을 과장하게 된다.
- 낮은가격순 정렬은 이 수식을 SQL 표현식으로 평가해 `NORMAL`의 `price`와 함께 정렬한다(`LIST-DUTCH-003`). 정렬 기준 시각은 쿼리 실행 시각이며, 검색 응답 형식과 필터 조합은 `search-api.md`가 정본이다.

### 2.4 매물 표현 (`listing` 공통 JSON)

```json
{
  "listingId": 5120,
  "sellerId": 880,
  "performanceId": 101,
  "sessionId": 4410,
  "sessionStartsAt": "2026-09-12T19:30:00+09:00",
  "type": "NORMAL",
  "quantity": 2,
  "seatType": "RESERVED",
  "seatGrade": "VIP",
  "floor": 1,
  "zone": "A",
  "rowNo": "12",
  "seatNumbers": [5, 7],
  "entryNo": null,
  "sellerAttestedAdjacent": true,
  "delivery": ["PIN", "SHIPPING"],
  "price": 105000,
  "faceValue": 132000,
  "currentUnitPrice": 105000,
  "discountRate": 20,
  "negotiable": true,
  "dutch": null,
  "description": "본인 사정으로 양도합니다.",
  "status": "AVAILABLE",
  "version": 0,
  "createdAt": "2026-08-27T14:02:11+09:00"
}
```

- `reservedBuyerId`·`reservedUntil`은 판매자 본인과 예약 구매자에게만 노출한다(ERD §3.6의 `본인`). 공개 상세 응답에는 넣지 않는다.
- `price`는 `NORMAL`만 값을 가진다. `DUTCH`는 `price: null`이고 `dutch` 객체가 채워진다.
- `updated_at`은 어떤 응답에도 넣지 않는다(ERD §3.6 `비노출`).

---

## 3. 매물 엔드포인트

### POST /api/listings

매물을 등록한다.

- **액터**: `USER`(판매자)
- **소유 조건**: 생성 결과는 인증 사용자 소유(`listing.seller_id = :authUserId`)로 고정한다. 요청에 판매자 식별자를 싣지 않는다.
- **헤더**: `Authorization` 필수. `Idempotency-Key`는 요구하지 않는다(외부 금융망 호출 없음)
- **`version`**: 없음. 새 행은 `version = 0`, `status = AVAILABLE`로 생성한다

요청 스키마 — 공통 필드

| 필드 | 필수 | 설명·생략 시 |
|---|---|---|
| `performanceId` | Y | 없으면 422 `VALIDATION_FAILED`, 존재하지 않으면 404 `PERFORMANCE_NOT_FOUND` |
| `sessionStartsAt` | Y | 회차 날짜·시간. 회차 확보(생성·재사용·유일성)는 `PERF-SESSION-003`이 수행한다 |
| `quantity` | Y | 1 이상 정수. 부분 판매가 없으므로 매수는 거래 단위 그 자체다 |
| `seatType` | Y | `RESERVED` \| `STANDING` |
| `seatGrade` | Y | 좌석등급 |
| `delivery` | Y | `PIN`·`ONSITE`·`SHIPPING`·`OTHER`의 부분집합, 최소 1개 |
| `type` | Y | `NORMAL` \| `DUTCH` |
| `faceValue` | 조건부 | §2.1의 분기. 파싱 실패 공연에서만 필수 |
| `zone` | N | 생략 시 `NULL`. 대체 문자열을 넣지 않는다 |
| `description` | N | 생략 시 `NULL`. 최대 1000자 |
| `sellerAttestedAdjacent` | N | 생략 시 `false` |

좌석유형별 추가 필드

| 필드 | `RESERVED` | `STANDING` |
|---|---|---|
| `floor` | 필수 (정수) | **금지**. 실리면 422 `SEAT_FIELDS_NOT_ALLOWED` |
| `rowNo` | 필수 (문자열) | **금지**. 실리면 422 `SEAT_FIELDS_NOT_ALLOWED` |
| `seatNumbers` | 필수. 길이 = `quantity`, 중복 금지 | 금지 |
| `entryNo` | 금지 | 필수. 길이 = `quantity` |
| `sellerAttestedAdjacent` | `quantity >= 2`일 때만 `true` 가능 | 항상 `false`. `true`면 422 |

매물유형별 가격 필드

| 필드 | `NORMAL` | `DUTCH` |
|---|---|---|
| `price` | 필수 | 금지. 저장하지 않는다 |
| `negotiable` | N (기본 `false`) | 금지. `DUTCH`는 가격제안 대상이 아니다 |
| `dutch.startPrice` / `floorPrice` / `stepAmount` / `stepIntervalMin` / `startedAt` | 금지 | 전부 필수 |

**배송비 필드는 이 스키마에 없다.** 어떤 이름으로 실어도 400 `UNKNOWN_FIELD`다. 조용히 무시하지 않는 이유는 무시하면 판매자가 자기 값이 반영됐다고 믿기 때문이고, 판매자가 배송비를 정할 수 있으면 정가 초과분을 배송비에 숨겨 `LIST-PRICE-002`의 상한 전체가 무의미해지기 때문이다.

요청 예시 A — 지정석 · 일반매물 · 연석 보증 (파싱 성공 공연이라 `faceValue`를 싣지 않는다)

```json
{
  "performanceId": 101,
  "sessionStartsAt": "2026-09-12T19:30:00+09:00",
  "quantity": 2,
  "seatType": "RESERVED",
  "seatGrade": "VIP",
  "floor": 1,
  "zone": "A",
  "rowNo": "12",
  "seatNumbers": [5, 7],
  "sellerAttestedAdjacent": true,
  "delivery": ["PIN", "SHIPPING"],
  "type": "NORMAL",
  "price": 105000,
  "negotiable": true,
  "description": "본인 사정으로 양도합니다."
}
```

요청 예시 B — 스탠딩 · 더치옥션 (파싱 실패 공연이라 `faceValue`가 필수다)

```json
{
  "performanceId": 214,
  "sessionStartsAt": "2026-09-20T18:00:00+09:00",
  "quantity": 3,
  "seatType": "STANDING",
  "seatGrade": "STANDING A",
  "zone": null,
  "entryNo": [11, 12, 13],
  "delivery": ["ONSITE"],
  "type": "DUTCH",
  "faceValue": 132000,
  "dutch": {
    "startPrice": 100000,
    "floorPrice": 60000,
    "stepAmount": 10000,
    "stepIntervalMin": 10,
    "startedAt": "2026-08-27T15:00:00+09:00"
  }
}
```

응답 `201 Created` — §2.4의 표현. 예시 B에 대한 응답(등록 직후, 하락 0회)

```json
{
  "listingId": 5121,
  "sellerId": 880,
  "performanceId": 214,
  "sessionId": 4487,
  "sessionStartsAt": "2026-09-20T18:00:00+09:00",
  "type": "DUTCH",
  "quantity": 3,
  "seatType": "STANDING",
  "seatGrade": "STANDING A",
  "floor": null,
  "zone": null,
  "rowNo": null,
  "seatNumbers": null,
  "entryNo": [11, 12, 13],
  "sellerAttestedAdjacent": false,
  "delivery": ["ONSITE"],
  "price": null,
  "faceValue": 132000,
  "currentUnitPrice": 100000,
  "discountRate": 24,
  "negotiable": false,
  "dutch": {
    "startPrice": 100000,
    "floorPrice": 60000,
    "stepAmount": 10000,
    "stepIntervalMin": 10,
    "startedAt": "2026-08-27T15:00:00+09:00"
  },
  "description": null,
  "status": "AVAILABLE",
  "version": 0,
  "createdAt": "2026-08-27T15:00:00+09:00"
}
```

검증 순서

1. 스키마 외 필드 → 400 `UNKNOWN_FIELD`. 값 검증보다 앞선다.
2. 공통 필수 필드 → 422 `VALIDATION_FAILED`.
3. 회차: `sessionStartsAt`이 KOPIS 공연기간 밖이면 422 `SESSION_OUT_OF_PERIOD`(`PERF-SESSION-005`), 처리 시점보다 미래가 아니면 422 `SESSION_ALREADY_STARTED`(`PERF-SESSION-007`). 두 경우 모두 회차도 매물도 만들지 않는다.
4. 좌석유형 분기 → 422 `SEAT_FIELDS_NOT_ALLOWED` / `SEAT_NUMBERS_COUNT_MISMATCH` / `ENTRY_NUMBERS_COUNT_MISMATCH` / `SEAT_NUMBER_DUPLICATED`.
5. 연석 보증 → 422 `ADJACENCY_NOT_ALLOWED`.
6. 거래방식 0개 → 422 `DELIVERY_METHOD_REQUIRED`.
7. `face_value` 확정(§2.1) → 422 `FACE_VALUE_REQUIRED`.
8. 가격 눈금·상한·더치 파라미터(§2.2).

연석 보증의 판정 범위: `listing`은 회차·층·구역·열을 각각 단일 컬럼으로 갖기 때문에 "모든 좌석이 같은 회차·층·구역·열"은 스키마 구조상 이미 참이다. 따라서 서버가 실제로 검사하는 것은 `seatNumbers`의 중복 금지 하나이며, **좌석번호의 산술적 연속성은 요구하지 않는다.** 홀짝 번호 체계가 있는 공연장에서 나란히 붙은 좌석이 5·7이 될 수 있어 연속성을 강제하면 실제 연석이 거절된다. 플랫폼은 통로와 블록 경계를 알 수 없으므로 붙어 있음을 판정하지 않고, 판정하는 척하지도 않는다. 보증이 사실과 다르면 구매자가 `FALSE_ADJACENCY` 사유로 분쟁을 제기한다.

부수 효과와 순서

1. 회차를 확보한다(`PERF-SESSION-003`). 기존 회차가 있으면 재사용하고 없으면 생성한다.
2. `listing` 행을 `status = AVAILABLE`, `version = 0`으로 저장한다. `DUTCH`면 같은 트랜잭션에서 `listing_dutch` 행을 공유 기본키로 붙인다.
3. **같은 트랜잭션에서** 이 매물에 대한 매칭을 1회 실행한다(`LIST-STATE-001`). 트리거·후보 순서·동시성은 `AP-MATCH-001`·`AP-MATCH-008`이 정본이다.
4. 매칭이 체결되면 응답의 `status`는 이미 `PAYMENT_PENDING` 또는 `SOLD`일 수 있다. 등록 응답은 그 해소된 상태를 싣는다.

오류

| HTTP | `code` | 조건 |
|---|---|---|
| 400 | `UNKNOWN_FIELD` | 배송비 등 스키마에 없는 필드 |
| 404 | `PERFORMANCE_NOT_FOUND` | 공연 부재 |
| 422 | `VALIDATION_FAILED` | 공통 필수 필드 누락, `quantity < 1` |
| 422 | `SESSION_OUT_OF_PERIOD` | 회차 시각이 공연기간 밖 |
| 422 | `SESSION_ALREADY_STARTED` | 회차 시각이 처리 시점보다 미래가 아님 |
| 422 | `SEAT_FIELDS_NOT_ALLOWED` | `STANDING`에 `floor`·`rowNo`·`seatNumbers`, `RESERVED`에 `entryNo` |
| 422 | `SEAT_NUMBERS_COUNT_MISMATCH` | `RESERVED`의 `seatNumbers` 길이 ≠ `quantity` |
| 422 | `ENTRY_NUMBERS_COUNT_MISMATCH` | `STANDING`의 `entryNo` 길이 ≠ `quantity` |
| 422 | `SEAT_NUMBER_DUPLICATED` | `seatNumbers`에 중복 |
| 422 | `ADJACENCY_NOT_ALLOWED` | `STANDING`이거나 `quantity < 2`인데 `sellerAttestedAdjacent = true` |
| 422 | `DELIVERY_METHOD_REQUIRED` | `delivery`가 빈 배열 |
| 422 | `FACE_VALUE_REQUIRED` | 파싱 실패 공연인데 `faceValue` 누락 |
| 422 | `PRICE_EXCEEDS_FACE_VALUE` | `price > faceValue` 또는 `dutch.startPrice > faceValue` |
| 422 | `PRICE_UNIT_INVALID` | 1,000 배수·1,000 하한 위반 |
| 422 | `DUTCH_PARAMS_INVALID` | `floorPrice <= 0`, `floorPrice > startPrice`, `stepAmount < 1`, `stepIntervalMin < 1` |

- **요구사항**: LIST-REG-001, LIST-REG-002, LIST-REG-003, LIST-REG-004, LIST-REG-005, LIST-REG-006, LIST-SEAT-001, LIST-SEAT-002, LIST-SEAT-003, LIST-SEAT-004, LIST-PRICE-001, LIST-PRICE-002, LIST-PRICE-003, LIST-PRICE-004, LIST-PRICE-006, LIST-STATE-001, LIST-DELIV-001, LIST-DELIV-002

### GET /api/listings/{listingId}

매물 상세를 조회한다. 공개 읽기다.

- **액터**: 누구나. 토큰이 없어도 호출할 수 있다
- **소유 조건**: 없다. 단 `reservedBuyerId`·`reservedUntil`은 판매자 본인과 그 예약 구매자에게만 실린다
- **읽기 조건**: `listing.deleted_at IS NULL`. 비활성(소프트 삭제)된 매물은 404 `LISTING_NOT_FOUND`다
- **헤더**: `Authorization` 선택
- **`version`**: 없음. 응답에 현재 `version`을 싣고 수정·비활성 요청은 그 값을 되돌려 보낸다

경로 파라미터: `listingId` — `listing.id`

요청 본문 없음.

응답 `200 OK` — 더치 매물, 시작 후 25분 경과(하락 2회)

```json
{
  "listingId": 5121,
  "sellerId": 880,
  "sellerNickname": "티켓요정",
  "sellerTrustScore": 4.6,
  "performanceId": 214,
  "sessionId": 4487,
  "sessionStartsAt": "2026-09-20T18:00:00+09:00",
  "type": "DUTCH",
  "quantity": 3,
  "seatType": "STANDING",
  "seatGrade": "STANDING A",
  "floor": null,
  "zone": null,
  "rowNo": null,
  "seatNumbers": null,
  "entryNo": [11, 12, 13],
  "sellerAttestedAdjacent": false,
  "delivery": ["ONSITE"],
  "price": null,
  "faceValue": 132000,
  "currentUnitPrice": 80000,
  "discountRate": 39,
  "negotiable": false,
  "dutch": {
    "startPrice": 100000,
    "floorPrice": 60000,
    "stepAmount": 10000,
    "stepIntervalMin": 10,
    "startedAt": "2026-08-27T15:00:00+09:00",
    "nextDropAt": "2026-08-27T15:30:00+09:00",
    "nextUnitPrice": 70000
  },
  "description": null,
  "status": "AVAILABLE",
  "version": 0,
  "createdAt": "2026-08-27T15:00:00+09:00",
  "pricedAt": "2026-08-27T15:25:00+09:00"
}
```

- `currentUnitPrice` 80,000 = `max(60000, 100000 - 10000 × ⌊25 / 10⌋)`이며 `discountRate` 39 = `⌊(132000 - 80000) × 100 / 132000⌋`다. 두 값 모두 계산 결과이고 이 조회로 `listing`·`listing_dutch`에 UPDATE는 0건이다.
- `pricedAt`은 그 계산의 기준 시각이다. 시간의 함수인 가격을 반환하면서 기준 시각을 빼면 클라이언트가 응답을 캐시했을 때 언제 가격인지 알 수 없다.
- `nextDropAt`·`nextUnitPrice`는 같은 네 파라미터에서 나오는 파생값이며 `currentUnitPrice`가 이미 `floorPrice`면 둘 다 `null`이다.
- `NORMAL` 매물은 `dutch: null`, `price = currentUnitPrice`다.
- 상태가 `AVAILABLE`이 아닌 매물도 조회된다. 구매 가능 여부는 `status`로 판단한다.
- 구매는 `POST /api/listings/{listingId}/purchase`이며 `automatic-purchase-api.md` §4가 정본이다. 이 문서는 그 경로를 정의하지 않는다.

오류

| HTTP | `code` | 조건 |
|---|---|---|
| 404 | `LISTING_NOT_FOUND` | 매물 부재 |

- **요구사항**: LIST-PRICE-001, LIST-PRICE-005, LIST-DUTCH-001, LIST-DUTCH-002, LIST-SEAT-001, LIST-REG-004

### PATCH /api/listings/{listingId}

매물을 수정한다.

- **액터**: `USER`(그 매물의 판매자)
- **소유 조건**: `listing.id = :listingId AND listing.seller_id = :authUserId`. 아니면 403 `FORBIDDEN`
- **헤더**: `Authorization` 필수
- **상태·`version` 전제조건**: `listing.status = 'AVAILABLE'`이고 `version`이 일치해야 한다. 둘 중 하나라도 어긋나면 409다

수정 가능 필드는 등록 스키마의 부분집합이다. 실린 필드만 바꾸고 실리지 않은 필드는 그대로 둔다.

| 필드 | 수정 | 비고 |
|---|---|---|
| `price`, `negotiable` | 가능 (`NORMAL`만) | `LIST-PRICE-002`·`LIST-PRICE-006` 재검사 |
| `quantity`, `seatGrade`, `floor`, `zone`, `rowNo`, `seatNumbers`, `entryNo`, `sellerAttestedAdjacent` | 가능 | 좌석유형 분기 규칙을 등록과 동일하게 재검사 |
| `delivery`, `description` | 가능 | 최소 1개 규칙 유지 |
| `faceValue` | 조건부 | 파싱 성공 공연에서는 값이 반영되지 않는다(§2.1). 파싱 실패 공연에서만 반영되며 반영 후 가격 상한을 재검사한다 |
| `type` | 불가 | `DUTCH` ↔ `NORMAL` 전환 없음 |
| `seatType` | 불가 | 좌석 컬럼 집합 자체가 달라진다. 바꾸려면 삭제 후 재등록한다 |
| `performanceId`, `sessionStartsAt` | 불가 | 회차가 바뀌면 다른 매물이다 |
| `dutch.*` | 불가 | `LIST-DUTCH-007` |
| 배송비 | 스키마에 없음 | 400 `UNKNOWN_FIELD` |

`type`과 더치 파라미터의 수정 불가는 `now >= listing_dutch.started_at`인 매물에서 409 `DUTCH_AUCTION_STARTED`로 나타난다. 진행 중인 옥션의 계수를 바꾸면 이미 표시된 가격 곡선이 소급해 달라지고 "수식이 곧 이력"이라는 전제가 깨진다. 조건을 바꾸려면 매물을 비활성하고 다시 등록한다.

요청

```json
{
  "version": 0,
  "price": 98000,
  "negotiable": false,
  "delivery": ["PIN"]
}
```

응답 `200 OK` — §2.4의 표현, `version`이 1 증가한 값

```json
{
  "listingId": 5120,
  "type": "NORMAL",
  "price": 98000,
  "faceValue": 132000,
  "currentUnitPrice": 98000,
  "discountRate": 25,
  "negotiable": false,
  "delivery": ["PIN"],
  "status": "AVAILABLE",
  "version": 1
}
```

부수 효과와 순서

1. 매물 행을 잠그고 `status = 'AVAILABLE'`과 `version` 일치를 확인한다.
2. 변경을 기록하고 `version`을 1 증가시킨다.
3. **같은 트랜잭션에서 매칭을 다시 실행한다**(`LIST-STATE-002`). 공개가격 인하는 선등록 에이전트를 즉시 깨우므로, 특정 구매자와 합의한 값으로 내리는 협상은 수정이 아니라 `price_offer`로 처리한다(`offer-chat-api.md`가 정본).
4. 매칭이 체결되면 응답의 `status`가 `PAYMENT_PENDING` 또는 `SOLD`일 수 있다.

오류

| HTTP | `code` | 조건 |
|---|---|---|
| 400 | `UNKNOWN_FIELD` | 배송비 등 스키마에 없는 필드 |
| 403 | `FORBIDDEN` | 타인 매물 |
| 404 | `LISTING_NOT_FOUND` | 매물 부재 |
| 409 | `LISTING_NOT_AVAILABLE` | `RESERVED`·`PAYMENT_PENDING`·`SOLD`·`SUSPENDED_BY_POLICY` |
| 409 | `VERSION_CONFLICT` | `version` 불일치 |
| 409 | `DUTCH_AUCTION_STARTED` | 시작된 더치 매물의 `type`·`dutch.*` 수정 |
| 422 | `FIELD_NOT_EDITABLE` | `seatType`·`performanceId`·`sessionStartsAt` 수정 시도 |
| 422 | `PRICE_EXCEEDS_FACE_VALUE` / `PRICE_UNIT_INVALID` / `SEAT_FIELDS_NOT_ALLOWED` / `SEAT_NUMBERS_COUNT_MISMATCH` / `ENTRY_NUMBERS_COUNT_MISMATCH` / `SEAT_NUMBER_DUPLICATED` / `ADJACENCY_NOT_ALLOWED` / `DELIVERY_METHOD_REQUIRED` / `VALIDATION_FAILED` | 등록과 같은 조건 |

- **요구사항**: LIST-STATE-002, LIST-PRICE-002, LIST-PRICE-003, LIST-PRICE-004, LIST-PRICE-006, LIST-DUTCH-007, LIST-SEAT-002, LIST-SEAT-003, LIST-SEAT-004, LIST-DELIV-001, LIST-DELIV-002

### DELETE /api/listings/{listingId}

매물을 비활성한다.

- **액터**: `USER`(그 매물의 판매자)
- **소유 조건**: `listing.id = :listingId AND listing.seller_id = :authUserId`. 아니면 403 `FORBIDDEN`
- **헤더**: `Authorization` 필수
- **상태·`version` 전제조건**: `listing.status = 'AVAILABLE'`이고 `version`이 일치해야 한다

쿼리 파라미터

| 이름 | 필수 | 설명 |
|---|---|---|
| `version` | Y | 정수. 불일치 시 409 `VERSION_CONFLICT` |

요청 예: `DELETE /api/listings/5120?version=1`

응답 `200 OK`

```json
{
  "listingId": 5120,
  "status": "AVAILABLE",
  "deletedAt": "2026-08-27T16:10:00+09:00",
  "version": 2
}
```

비활성의 의미와 그 처리 방식

- `listing` 행은 지우지 않고 **소프트 삭제 컬럼 `listing.deleted_at`에 현재 시각을 쓴다**(ERD §3.6). `listing.status`는 마지막 값 그대로 두고 건드리지 않는다. 새 `listing.status` 값도 만들지 않는다(§5의 추가 결정).
- `SUSPENDED_BY_POLICY`를 쓰지 않는 이유는 그 값의 뜻이 "정책 위반으로 정지됨"이기 때문이다. 판매자가 스스로 내린 매물이나 회차가 지나 자동으로 내려간 매물을 그 값으로 적으면 제재당한 매물로 표시된다.
- 읽기 경로는 전부 `deleted_at IS NULL`을 추가로 확인한다 — 매칭 후보 선별(`AP-MATCH-004`), 수동 구매(`ESCROW-BUY-001`), 검색 결과와 옵션 집계(`SRCH-FLT-006`), 매물 상세(`GET /api/listings/{listingId}`)다. 상세 조회는 `deleted_at`이 non-null이면 404 `LISTING_NOT_FOUND`다. `GET /api/listings/mine`만 예외로 계속 보여 주며 `deletedAt`을 함께 싣는다.
- 행을 남기는 이유는 그 매물의 `price_offer`·`chat_room`·`chat_message`가 `listing_id`를 참조하고 있고, ERD §4의 외래키 기본 동작이 `RESTRICT`이기 때문이다. 판매를 접는 행위가 이미 오간 대화와 제안 이력을 지울 이유도 없다.
- `AVAILABLE`이 아닌 상태에서의 요청은 409다. 진행 중인 주문의 근거 데이터를 판매자가 지울 수 없어야 한다. 이미 `deleted_at`이 채워진 매물에 대한 재요청도 409 `LISTING_NOT_AVAILABLE`이다.
- 비활성한 매물은 `GET /api/listings/mine`에 계속 보이며 `POST /api/listings/{listingId}/reactivate`로 판매자가 되살릴 수 있다(그 경로가 `deleted_at`을 NULL로 되돌린다).

부수 효과: 매칭을 실행하지 않는다. 알림도 외부 호출도 없다. `PENDING` 가격제안의 처리는 `offer-chat-api.md`가 정본이다.

오류

| HTTP | `code` | 조건 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | `version` 쿼리 파라미터 누락 |
| 403 | `FORBIDDEN` | 타인 매물 |
| 404 | `LISTING_NOT_FOUND` | 매물 부재 |
| 409 | `LISTING_NOT_AVAILABLE` | `AVAILABLE`이 아님 |
| 409 | `VERSION_CONFLICT` | `version` 불일치 |

- **요구사항**: LIST-STATE-003

### GET /api/listings/mine

판매자 본인의 매물 목록을 조회한다.

- **액터**: `USER`(판매자)
- **소유 조건**: `listing.seller_id = :authUserId`. 다른 사용자의 매물은 어떤 파라미터로도 조회되지 않는다
- **헤더**: `Authorization` 필수
- **`version`**: 없음(읽기)

쿼리 파라미터

| 이름 | 필수 | 기본값 | 설명 |
|---|---|---|---|
| `status` | N | 전체 | `AVAILABLE`·`RESERVED`·`PAYMENT_PENDING`·`SUSPENDED_BY_POLICY`·`SOLD` 중 하나 |
| `deleted` | N | 전체 | `true`면 비활성(`deleted_at` non-null) 매물만, `false`면 활성 매물만 |
| `cursor` | N | 없음 | 커서 |
| `limit` | N | 20 | 최대 100 |

정렬은 `created_at DESC, id DESC` 고정이다. 낮은가격순 같은 가격 정렬은 `search-api.md`가 정본이며 여기서 제공하지 않는다.

응답 `200 OK`

```json
{
  "items": [
    {
      "listingId": 5121,
      "performanceId": 214,
      "performanceTitle": "여름밤 콘서트",
      "sessionStartsAt": "2026-09-20T18:00:00+09:00",
      "type": "DUTCH",
      "quantity": 3,
      "seatType": "STANDING",
      "seatGrade": "STANDING A",
      "faceValue": 132000,
      "currentUnitPrice": 80000,
      "discountRate": 39,
      "delivery": ["ONSITE"],
      "status": "AVAILABLE",
      "deletedAt": null,
      "reservedBuyerId": null,
      "reservedUntil": null,
      "version": 0,
      "createdAt": "2026-08-27T15:00:00+09:00"
    },
    {
      "listingId": 5120,
      "performanceId": 101,
      "performanceTitle": "가을 뮤지컬",
      "sessionStartsAt": "2026-09-12T19:30:00+09:00",
      "type": "NORMAL",
      "quantity": 2,
      "seatType": "RESERVED",
      "seatGrade": "VIP",
      "faceValue": 132000,
      "currentUnitPrice": 98000,
      "discountRate": 25,
      "delivery": ["PIN"],
      "status": "AVAILABLE",
      "deletedAt": "2026-08-27T16:10:00+09:00",
      "reservedBuyerId": null,
      "reservedUntil": null,
      "version": 2,
      "createdAt": "2026-08-27T14:02:11+09:00"
    }
  ],
  "nextCursor": null,
  "pricedAt": "2026-08-27T15:25:00+09:00"
}
```

- 더치 매물의 `currentUnitPrice`·`discountRate`는 목록에서도 §2.3의 수식으로 계산하며 저장하지 않는다. `pricedAt`이 목록 전체의 계산 기준 시각이다.
- `reservedBuyerId`·`reservedUntil`은 판매자 본인 응답이므로 실린다.
- `deletedAt`이 non-null인 매물은 비활성 상태다. `status`는 비활성 직전 값 그대로이며, 위 두 번째 항목이 판매자가 스스로 내린 `AVAILABLE` 매물이다.

오류

| HTTP | `code` | 조건 |
|---|---|---|
| 401 | `UNAUTHENTICATED` | 토큰 없음·무효 |
| 422 | `VALIDATION_FAILED` | 고정 어휘 밖의 `status`, `limit > 100` |

- **요구사항**: LIST-STATE-003, LIST-STATE-006, LIST-PRICE-005, LIST-DUTCH-001

### POST /api/listings/{listingId}/reactivate

제재로 정지된 매물과 비활성(소프트 삭제)된 매물을 다시 유통에 올린다.

- **액터**: `USER`(그 매물의 판매자 본인)
- **소유 조건**: `listing.id = :listingId AND listing.seller_id = :authUserId`. 제3자의 요청은 403 `FORBIDDEN`이며 관리자도 이 전이를 쓰지 않는다
- **헤더**: `Authorization` 필수
- **상태·`version` 전제조건**: `listing.status = 'SUSPENDED_BY_POLICY'` **또는** `listing.deleted_at IS NOT NULL`이고 `version`이 일치해야 한다

요청

```json
{ "version": 2 }
```

응답 `200 OK`

```json
{
  "listingId": 5120,
  "status": "AVAILABLE",
  "deletedAt": null,
  "version": 3
}
```

검증과 부수 효과의 순서

1. 소유 확인. 아니면 403.
2. 매물 행을 잠그고 `status = 'SUSPENDED_BY_POLICY'`이거나 `deleted_at`이 non-null인지 확인. 둘 다 아니면 409 `LISTING_NOT_SUSPENDED`.
3. `version` 일치 확인. 아니면 409 `VERSION_CONFLICT`.
4. 회차 시각 확인. `performance_session.starts_at`이 이미 지났으면 409 `SESSION_ALREADY_STARTED`. 지난 회차 매물을 되살려도 §4의 비활성 스케줄러가 1분 안에 다시 내리므로 그 왕복을 여기서 끊는다.
5. **판매자 상태 가드**(`LIST-STATE-007`): `user.seller_status`를 읽는다. `ACTIVE`가 아니면 409 `SELLER_SUSPENDED`이며 `listing.status`는 그대로다. `LIST-STATE-007`이 규정하는 "`AVAILABLE` 대신 `SUSPENDED_BY_POLICY`를 쓴다"는 규칙과 충돌하지 않는다 — 이 경로에서는 현재 값이 이미 `SUSPENDED_BY_POLICY`이므로 대체 기록이 무변경이고, 그 사실을 판매자에게 알려야 하므로 성공이 아니라 409로 응답한다. **아직 제재 중인 판매자의 재활성화 요청은 이 단계에서 실패한다.**
6. `deleted_at`을 NULL로 되돌리고 `status`가 `SUSPENDED_BY_POLICY`였다면 `AVAILABLE`로 쓴 뒤 `version`을 1 증가시킨다.
7. **같은 트랜잭션에서 매칭을 1회 실행한다.** 이 실행은 `AP-MATCH-001`의 "매물이 거래 가능 상태로 등록·수정된 순간" 트리거 계열에 속하며 새 트리거를 만드는 것이 아니다.

시간 경과나 스케줄러는 이 전이를 절대 기록하지 않는다. 제재 기간이 끝나 `seller_status`가 `ACTIVE`로 돌아와도(`ACC-SANCT-006`) `listing.status`는 그대로이며, 판매자 본인의 이 요청만이 매물을 되살린다. `seller_status`를 되돌리는 만료 스케줄러는 `automatic-purchase-api.md` §6.2의 `판매 정지 만료`이며 매물을 자동 재활성화하지 않는다.

오류

| HTTP | `code` | 조건 |
|---|---|---|
| 403 | `FORBIDDEN` | 판매자 본인이 아님 |
| 404 | `LISTING_NOT_FOUND` | 매물 부재 |
| 409 | `LISTING_NOT_SUSPENDED` | `SUSPENDED_BY_POLICY`도 아니고 `deleted_at`도 NULL임 |
| 409 | `VERSION_CONFLICT` | `version` 불일치 |
| 409 | `SELLER_SUSPENDED` | `seller_status`가 `ACTIVE`가 아님 |
| 409 | `SESSION_ALREADY_STARTED` | 지목한 회차가 이미 시작함 |
| 422 | `VALIDATION_FAILED` | `version` 누락 |

- **요구사항**: LIST-STATE-006, LIST-STATE-007

---

## 4. 내부 트리거 (엔드포인트 없음)

아래 두 동작에는 HTTP 경로가 없다. 실행 주체는 서버 코드 한 군데이며 매물마다 스레드·큐를 두지 않는다.

| 내부 트리거 | 실행 시점 | 하는 일 | 요구사항 |
|---|---|---|---|
| 더치 틱 | `@Scheduled(fixedDelay = 60_000)` | 최근 70초 안에 하락 경계를 넘긴 `AVAILABLE` 더치 매물마다 건별 트랜잭션으로 매칭을 1회 호출 | LIST-DUTCH-004, LIST-DUTCH-005, LIST-DUTCH-006, LIST-DUTCH-001 |
| 회차 경과 매물 비활성 스케줄러 | `@Scheduled(fixedDelay = 60_000)` | `AVAILABLE`이고 `deleted_at IS NULL`이면서 `performance_session.starts_at`이 지난 매물에 `DELETE /api/listings/{listingId}`와 같은 비활성 처리(`deleted_at = now`)를 적용 | LIST-STATE-008, LIST-STATE-003 |

### 4.1 더치 틱

```java
@Scheduled(fixedDelay = 60_000)
void tick() {
    for (Long id : dutchRepo.findRecentlyDropped()) {   // 최근 70초 내 하락 경계를 넘긴 AVAILABLE 더치
        self.onListingAvailable(id);                    // 건별 트랜잭션
    }
}
```

- 대상 선별은 SQL 한 줄이다. `⌊경과분 / step_interval_min⌋` 값이 70초 전과 지금이 다르고 `listing.status = 'AVAILABLE'`인 더치 매물만 고른다. `ix_dutch_started (started_at)`이 이 조회의 인덱스다. 대부분의 분에는 0~2건이다.
- `AVAILABLE`이 아닌 더치 매물은 조회 단계에서 뺀다. 매칭 함수 첫 줄에서 어차피 걸러지지만 조회에서 빼는 편이 짧다.
- 매물 하나의 트랜잭션이 실패해도 같은 틱의 나머지 매물 처리를 중단하지 않는다.
- **조회 창 70초는 주기 60초보다 일부러 길다.** 연속한 두 틱의 대상이 겹치게 해 스케줄러가 한 번 지연돼도 하락 한 칸이 통째로 사라지지 않게 한다. 매칭 함수가 매물 행을 잠그고 `AVAILABLE`이 아니면 즉시 끝나므로 같은 매물에 두 번 호출돼도 `order`는 최대 1건이다. 중복 호출이 무해하니 놓치는 것보다 겹치는 게 낫다.
- 마지막 실행 시각도 이벤트 큐도 저장하지 않는다. 서버가 꺼져 있던 동안 지나간 하락은 밀린 틱을 되돌려 실행하지 않고 `AVAILABLE` 매물 복구 스캔(`AP-MATCH-001`, `automatic-purchase-api.md` §6.2)이 메꾼다. 재시작 후 첫 스캔이 그 매물을 다시 볼 때 가격은 이미 수식으로 정확하므로 놓친 하락 횟수를 셀 필요가 없다.
- 체결 시각의 계산 단가는 `payment`·`order`에 스냅샷된다(`AP-MATCH-009`가 정본).

### 4.2 회차 경과 매물 비활성 스케줄러

- 판정은 `Asia/Seoul` 기준 현재 시각과 `performance_session.starts_at`의 비교 하나다.
- 대상은 `listing.status = 'AVAILABLE' AND deleted_at IS NULL`뿐이다. `RESERVED`와 `PAYMENT_PENDING`은 10분 예약이나 카드 승인이 진행 중이므로 건드리지 않고 각자의 규칙대로 끝맺는다. 그 결과 매물이 `AVAILABLE`로 돌아오면 다음 스캔이 그때 집어간다. `SUSPENDED_BY_POLICY`와 `SOLD`는 이미 `AVAILABLE`이 아니므로 대상이 아니고, 이미 `deleted_at`이 채워진 매물은 두 번 처리하지 않는다.
- 처리는 `DELETE /api/listings/{listingId}`와 완전히 같다 — 행을 남기고 `deleted_at`에 현재 시각을 쓰며 `version`을 1 증가시킨다. `listing.status`는 건드리지 않고 새 `listing.status` 값도 만들지 않는다.
- 매물 하나마다 별도 트랜잭션이며 한 건의 실패가 같은 회차 나머지 매물의 처리를 막지 않는다. 더치 틱과 같은 처리 형태다.
- 등록 시점 검증(`PERF-SESSION-007`)과 짝을 이룬다. 전자는 지난 회차로 새 매물이 들어오는 것을 막고 후자는 등록 이후 회차가 지나간 기존 매물을 유통에서 뺀다. 둘 중 하나만으로는 구멍이 남는다.
- 주기는 더치 틱이 이미 쓰는 1분을 그대로 재사용한다. 회차 경과 판정에 1분 미만의 정밀도가 필요하지 않다.

### 4.3 이 문서 밖에서 매물 상태를 쓰는 경로

`LIST-STATE-007`의 판매자 상태 가드는 `listing.status`를 `AVAILABLE`로 되돌리는 **모든 경로**에 걸린다. 아래 여섯 경로가 그 대상이며 각 경로의 정본은 오른쪽 문서다. 가드는 복귀를 수행하는 그 트랜잭션 안에서 `user.seller_status`를 읽고 `ACTIVE`가 아니면 `AVAILABLE` 대신 `SUSPENDED_BY_POLICY`를 쓴다. 별도 보정 배치를 두지 않는다.

| 복귀 경로 | 정본 |
|---|---|
| 가격제안 10분 예약 만료 | `OFFER-RESV-003` |
| 카드 승인 실패·명확한 거절로 인한 복귀 | `AP-PAY-004` |
| 대사로 승인 결과가 뒤집혀 체결이 보상 취소되는 경로 | `AP-REC-001`, `AP-PAY-004` |
| 승인 성공 후 로컬 확정 실패로 보상 환불까지 끝난 뒤의 재공개 | `AP-PAY-008` |
| `AVAILABLE` 매물 복구 스캔 | `AP-MATCH-001` |
| 판매자 본인의 재활성화 요청 | 이 문서 `POST /api/listings/{listingId}/reactivate` |

---

## 5. 추가 결정

요구사항 문서가 결론만 주고 표현을 남긴 지점 두 개를 여기서 확정한다.

1. **비활성의 저장 표현 = 소프트 삭제 컬럼 `listing.deleted_at`.** `LIST-STATE-003`은 "삭제하거나 비활성화"라고만 쓰고 `LIST-STATE-008`은 "새 `listing.status` 값을 만들지 않는다"고 못 박는다. 행을 물리적으로 지우는 쪽은 택할 수 없다 — `price_offer`·`chat_room`·`chat_message`가 `listing_id`를 `RESTRICT`로 참조하고 있어 지우려면 오간 대화와 제안 이력까지 함께 지워야 하고, 그것은 판매를 접는 행위가 요구하는 범위를 넘는다. 남은 선택지 중 `SUSPENDED_BY_POLICY`를 재사용하는 쪽도 택하지 않았다. 그 값의 뜻은 "정책 위반으로 정지됨"이고, 판매자가 스스로 내린 매물과 회차가 지나 내려간 매물이 제재당한 매물로 표시되기 때문이다. 그래서 상태 어휘를 건드리지 않고 `listing.deleted_at DATETIME(6) NULL` 한 컬럼을 더한다. 비활성된 매물은 마지막 `status`를 그대로 유지한 채 `deleted_at`이 non-null이 되고, 모든 읽기 경로가 `deleted_at IS NULL`을 함께 본다. 되살리기는 `POST /api/listings/{listingId}/reactivate`가 `deleted_at`을 NULL로 되돌리는 것이며, 이는 "비활성화"라는 단어가 이미 뜻하는 가역성이다. ERD §5.1의 상태 전이표는 이 결정으로 한 행도 늘지 않는다 — 비활성은 상태 전이가 아니기 때문이다.
2. **재활성화의 회차 경과 가드.** `LIST-STATE-006`은 회차 시각을 언급하지 않는다. 그대로 두면 지난 회차 매물이 `AVAILABLE`로 올라갔다가 1분 안에 §4.2 스케줄러에 다시 내려가는 왕복이 생기고, 그 1분 동안 구매 가능한 것으로 보인다. 등록이 `PERF-SESSION-007`로 막는 것과 같은 상황이므로 같은 오류코드(`SESSION_ALREADY_STARTED`)로 재활성화 시점에도 막는다.

추가 컬럼은 `listing.deleted_at DATETIME(6) NULL` 하나이며 근거는 위 1번이다. 그 밖의 모든 필드는 ERD §3.6 `listing`과 §3.7 `listing_dutch`의 컬럼이거나, 그 컬럼들에서 응답 시점에 계산되는 파생값(`currentUnitPrice`, `discountRate`, `pricedAt`, `nextDropAt`, `nextUnitPrice`)이다.

---

## 6. 요구사항 추적성

### 6.1 엔드포인트 → 요구사항

| # | 엔드포인트 | 액터 | 구현 요구사항 |
|---|---|---|---|
| 1 | `POST /api/listings` | USER(판매자) | LIST-REG-001, LIST-REG-002, LIST-REG-003, LIST-REG-004, LIST-REG-005, LIST-REG-006, LIST-SEAT-001, LIST-SEAT-002, LIST-SEAT-003, LIST-SEAT-004, LIST-PRICE-001, LIST-PRICE-002, LIST-PRICE-003, LIST-PRICE-004, LIST-PRICE-006, LIST-STATE-001, LIST-DELIV-001, LIST-DELIV-002 |
| 2 | `GET /api/listings/{listingId}` | 공개 | LIST-PRICE-001, LIST-PRICE-005, LIST-DUTCH-001, LIST-DUTCH-002, LIST-SEAT-001, LIST-REG-004 |
| 3 | `PATCH /api/listings/{listingId}` | USER(판매자) | LIST-STATE-002, LIST-PRICE-002, LIST-PRICE-003, LIST-PRICE-004, LIST-PRICE-006, LIST-DUTCH-007, LIST-SEAT-002, LIST-SEAT-003, LIST-SEAT-004, LIST-DELIV-001, LIST-DELIV-002 |
| 4 | `DELETE /api/listings/{listingId}` | USER(판매자) | LIST-STATE-003 |
| 5 | `GET /api/listings/mine` | USER(판매자) | LIST-STATE-003, LIST-STATE-006, LIST-PRICE-005, LIST-DUTCH-001 |
| 6 | `POST /api/listings/{listingId}/reactivate` | USER(판매자) | LIST-STATE-006, LIST-STATE-007 |

### 6.2 요구사항 → 트리거 (31개 전수)

`사용자 엔드포인트`의 숫자는 §6.1의 `#`다. `—`는 HTTP 경로가 하나도 없다는 뜻이다.

| 요구사항 | 사용자 엔드포인트 | 내부 트리거 | 구분 |
|---|---|---|---|
| LIST-REG-001 | 1 | — | 사용자 |
| LIST-REG-002 | 1 | — | 사용자 |
| LIST-REG-003 | 1 | — | 사용자 |
| LIST-REG-004 | 1, 2 | — | 사용자 |
| LIST-REG-005 | 1 | — | 사용자 |
| LIST-REG-006 | 1 | — | 사용자 |
| LIST-SEAT-001 | 1, 2 | — | 사용자 |
| LIST-SEAT-002 | 1, 3 | — | 사용자 |
| LIST-SEAT-003 | 1, 3 | — | 사용자 |
| LIST-SEAT-004 | 1, 3 | — | 사용자 |
| LIST-PRICE-001 | 1, 2 | — | 사용자 |
| LIST-PRICE-002 | 1, 3 | — | 사용자 |
| LIST-PRICE-003 | 1, 3 | — | 사용자 |
| LIST-PRICE-004 | 1, 3 | — | 사용자 |
| LIST-PRICE-005 | 2, 5 | — | 사용자 |
| LIST-PRICE-006 | 1, 3 | — | 사용자 |
| LIST-DUTCH-001 | 2, 5 | 더치 틱 | 사용자 + 내부 |
| LIST-DUTCH-002 | 2 | — | 사용자 |
| LIST-DUTCH-003 | — | 검색 정렬 SQL (`search-api.md`가 정본) | 내부 |
| LIST-DUTCH-004 | — | 더치 틱 | 내부 |
| LIST-DUTCH-005 | — | 더치 틱 | 내부 |
| LIST-DUTCH-006 | — | 더치 틱, `AVAILABLE` 매물 복구 스캔 | 내부 |
| LIST-DUTCH-007 | 3 | — | 사용자 |
| LIST-STATE-001 | 1 | — | 사용자 |
| LIST-STATE-002 | 3 | — | 사용자 |
| LIST-STATE-003 | 4, 5 | 회차 경과 매물 비활성 스케줄러 | 사용자 + 내부 |
| LIST-STATE-006 | 5, 6 | — | 사용자 |
| LIST-STATE-007 | 6 | §4.3의 다섯 복귀 경로 | 사용자 + 내부 |
| LIST-STATE-008 | — | 회차 경과 매물 비활성 스케줄러 | 내부 |
| LIST-DELIV-001 | 1, 3 | — | 사용자 |
| LIST-DELIV-002 | 1, 3 | — | 사용자 |

### 6.3 이 문서가 정의하지 않는 매물 관련 경로

| 경로 | 정본 |
|---|---|
| `POST /api/listings/{listingId}/purchase` | `automatic-purchase-api.md` §4 |
| 매물 검색·필터·정렬 | `search-api.md` |
| 공연·회차 조회 | `performance-catalog-api.md` |
| 가격제안·채팅 | `offer-chat-api.md` |
