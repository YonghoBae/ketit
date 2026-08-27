# 공연 카탈로그·회차 API 명세

> 파생 원본: `docs/superpowers/specs/2026-08-25-getit-design.md` (§4 정가 규칙, §5 KOPIS 연동, §6 좌석 모델)
> 요구사항: `docs/requirements/performance-catalog-requirements.md` (`PERF-*` 25개)
> ERD: `docs/erd/automatic-purchase-erd.md` §3.2 `performance`, §3.3 `performance_session`
> 형식·공통 규약 정본: `docs/api/automatic-purchase-api.md` §1
> 작성일: 2026-08-27

## 1. 범위와 경계

이 문서가 정의하는 엔드포인트는 정확히 5개다. 공통 규약(인증, 커서 페이지네이션, 시각·금액 표기, 오류 응답 형태, HTTP 상태 코드 규율, 비노출 규칙)은 `docs/api/automatic-purchase-api.md` §1이 정본이며 여기서 다시 쓰지 않는다.

이 문서가 정본인 것:

- 공연 카탈로그 목록·상세 조회
- 공연의 좌석등급·등급별 정가 조회와 파싱 성공 여부 노출
- 공연의 회차 목록 조회
- 회차 확보(생성 또는 재사용)가 **엔드포인트가 아니라 매물 등록 내부 동작**이라는 결정과 그 검증·경쟁 규칙
- KOPIS 주간 적재 배치의 주기·멱등성·부분 실패 처리와 그 실행 기록 조회

다른 문서가 정본인 것:

- **매물 검색·필터·정렬**은 `docs/api/search-api.md`, **매물 등록·수정**은 `docs/api/listing-api.md`가 정본이다. 이 문서의 공연 목록 조회는 매물 검색이 아니라 카탈로그 탐색이다.
- 결제·정산·에이전트·분쟁은 `docs/api/automatic-purchase-api.md`가 정본이다. 이 문서는 그 26개 경로를 재정의하지 않는다.

### 1.1 공개 읽기

이 문서의 공연·회차 조회 4개는 **공개 읽기**다. `Authorization` 헤더가 없어도 200이며 소유 조건이 없다. 관리자 엔드포인트 1개만 `ADMIN`을 요구한다.

### 1.2 회차 확보를 별도 엔드포인트로 두지 않는 이유

`PERF-SESSION-002`는 회차를 매물 등록 시 판매자가 입력하도록 정하고, `PERF-SESSION-005`·`PERF-SESSION-007`은 검증 실패의 결과를 "**매물 등록의 거부**"로 규정한다. 회차만 먼저 만드는 경로를 열면 매물 없는 고아 회차가 남고(`PERF-SESSION-006`에 따라 삭제되지도 않는다), 그 회차가 에이전트 만료 상한(`AP-REG-003`이 참조하는 마지막 회차 시작시각)을 부풀린다.

따라서 회차 확보는 `POST /api/listings`(정본: `listing-api.md`) 트랜잭션 안에서 수행하는 내부 동작이며, 이 문서 §6의 규칙을 그 트랜잭션이 그대로 따른다. 호출 주체는 매물 등록 서비스 하나뿐이고 외부에 노출되는 HTTP 경로는 없다.

### 1.3 추가 컬럼·테이블

ERD `docs/erd/automatic-purchase-erd.md`에 없고 이 문서가 요구하는 두 가지다. 관례는 기존 ERD와 동일하다(PK `BIGINT AUTO_INCREMENT`, 시각 `DATETIME(6)`).

| 대상 | 정의 | 근거 |
|---|---|---|
| `performance.seat_grade_parsed` | `BOOLEAN NOT NULL DEFAULT FALSE`. 참이면 `seat_grade_prices`에 쌍이 1개 이상, 거짓이면 정확히 `{}`. 두 값은 항상 같은 트랜잭션에서 함께 갱신한다 | `PERF-PRICE-003`이 파싱 결과를 `performance` 행의 **명시적 불리언**으로 저장하라고 규정한다. `seat_grade_prices`가 비었는지만 보면 적재 자체가 안 된 공연과 적재는 됐으나 파싱에 실패한 공연을 구분할 수 없다 |
| `performance_sync_run` | `id`, `started_at DATETIME(6) NOT NULL`, `finished_at DATETIME(6) NULL`, `attempted_count INT NOT NULL`, `created_count INT NOT NULL`, `updated_count INT NOT NULL`, `skipped_count INT NOT NULL`, `budget_exhausted BOOLEAN NOT NULL`, `failures JSON NOT NULL DEFAULT ('[]')`, `created_at DATETIME(6) NOT NULL`. 수정·삭제가 없으므로 `version`과 `updated_at`을 두지 않는다 | `PERF-BATCH-006`이 실행마다 시작·종료 시각, 시도·생성·갱신·건너뜀 건수, 항목별 실패 사유의 기록을 요구하고 "관리자는 이 기록으로 적재 상태를 확인한다"고 규정한다. `failures`의 각 원소는 `{ "kopisId": ..., "reason": ... }`이며 KOPIS 응답 원문을 담지 않는다 |

`budget_exhausted`를 상태 enum이 아닌 불리언으로 둔 이유는 `PERF-BATCH-003`이 한도 소진 중단을 **실패가 아닌 정상 종료**로 규정하기 때문이다. 구분해야 할 값이 둘뿐이라 새 어휘를 만들지 않는다.

### 1.4 공연 표현

아래 객체를 목록·상세가 공유한다. 비노출 컬럼(`kopis_id`, `last_synced_at`, `created_at`, `updated_at`)은 어떤 응답에도 넣지 않는다.

| JSON 필드 | ERD 컬럼 | 설명 |
|---|---|---|
| `id` | `performance.id` | 공연 식별자 |
| `title` | `performance.title` | 공연명 |
| `genre` | `performance.genre` | 장르. 없으면 `null` |
| `venueName` | `performance.venue_name` | 공연장명. 없으면 `null` |
| `posterUrl` | `performance.poster_url` | KOPIS가 준 URL 문자열 그대로. 미러링하지 않는다(`PERF-BATCH-009`) |
| `startsOn` | `performance.starts_on` | 공연 시작일 `YYYY-MM-DD` |
| `endsOn` | `performance.ends_on` | 공연 종료일 `YYYY-MM-DD` |

---

## 2. 공연 카탈로그 조회

### GET /api/performances

카탈로그에 적재된 공연 목록을 탐색한다. 매물 검색이 아니라 공연 선택 화면용이다.

- **액터**: 누구나(공개 읽기, 인증 불필요)
- **소유 조건**: 없다
- **쿼리**:

| 파라미터 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `q` | string | 없음 | 공연명 부분 일치. 1자 이상 100자 이하 |
| `genre` | string | 없음 | `performance.genre` 완전 일치 |
| `startsFrom` | date | 없음 | `ends_on >= startsFrom`. 이 날짜 이후까지 공연하는 것만 |
| `startsTo` | date | 없음 | `starts_on <= startsTo`. 이 날짜 이전에 시작하는 것만 |
| `cursor` | string | 없음 | 불투명 커서 |
| `limit` | int | 20 | 최대 100 |

- **정렬**: `starts_on ASC, id ASC`. 커서는 마지막 항목의 `(starts_on, id)`를 인코딩한다.
- **헤더**: 없음
- **본문**: 없음

요청 예시

```
GET /api/performances?q=레미제라블&genre=뮤지컬&startsFrom=2026-09-01&limit=2
```

응답 `200 OK`

```json
{
  "items": [
    {
      "id": 101,
      "title": "레미제라블 내한공연",
      "genre": "뮤지컬",
      "venueName": "블루스퀘어 신한카드홀",
      "posterUrl": "http://www.kopis.or.kr/upload/pfmPoster/PF_PF251017_260801_120000.gif",
      "startsOn": "2026-09-01",
      "endsOn": "2026-09-30"
    },
    {
      "id": 118,
      "title": "레미제라블 앙코르",
      "genre": "뮤지컬",
      "venueName": "예술의전당 오페라극장",
      "posterUrl": null,
      "startsOn": "2026-10-05",
      "endsOn": "2026-10-20"
    }
  ],
  "nextCursor": "eyJzdGFydHNPbiI6IjIwMjYtMTAtMDUiLCJpZCI6MTE4fQ==",
  "hasNext": true
}
```

- **상태·`version` 전제조건**: 없다. 조회 전용이며 어떤 행도 바꾸지 않는다.
- **멱등성**: 안전한 조회이므로 `Idempotency-Key`를 받지 않는다.
- **부수효과**: 없다. 요청 처리 중 KOPIS를 호출하지 않으며 GETIT DB만 읽는다(`PERF-BATCH-001`). KOPIS 장애 여부와 무관하게 마지막 성공 적재 스냅샷을 반환한다(`PERF-BATCH-002`). KOPIS가 더 이상 반환하지 않는 공연도 목록에서 사라지지 않는다(`PERF-BATCH-008`).

오류

| 코드 | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | 스키마에 없는 쿼리 파라미터, 해석할 수 없는 `cursor` |
| `VALIDATION_FAILED` | 422 | `limit`이 정수가 아니거나 1 미만·100 초과, `q` 길이 위반, `startsFrom`·`startsTo`가 `YYYY-MM-DD`가 아니거나 `startsFrom > startsTo` |

- **요구사항**: PERF-BATCH-001, PERF-BATCH-002, PERF-BATCH-008, PERF-BATCH-009

### GET /api/performances/{performanceId}

공연 한 건의 상세를 조회한다.

- **액터**: 누구나(공개 읽기, 인증 불필요)
- **소유 조건**: 없다
- **경로 파라미터**: `performanceId` — `performance.id`
- **쿼리·헤더·본문**: 없음

요청 예시

```
GET /api/performances/101
```

응답 `200 OK`

```json
{
  "id": 101,
  "title": "레미제라블 내한공연",
  "genre": "뮤지컬",
  "venueName": "블루스퀘어 신한카드홀",
  "posterUrl": "http://www.kopis.or.kr/upload/pfmPoster/PF_PF251017_260801_120000.gif",
  "startsOn": "2026-09-01",
  "endsOn": "2026-09-30",
  "seatScale": 1766,
  "seatGradeParsed": true,
  "seatGradePrices": { "VIP": 132000, "R": 110000, "S": 88000 },
  "sessionCount": 3
}
```

- `seatScale`은 공연장 총 객석수 **참고값**이며 좌석 선택·잔여좌석·연석 판정의 근거로 쓰지 않는다(`PERF-VERIFY-002`). 값이 없으면 `null`이다.
- `seatGradeParsed`가 `false`이면 `seatGradePrices`는 항상 `{}`다(`PERF-PRICE-003`).
- `sessionCount`는 그 공연에 대해 생성된 `performance_session` 행 수다. 0일 수 있다.
- `dtguidance`에서 유래한 필드는 없다. 저장하지 않으므로 노출할 값 자체가 없다(`PERF-SESSION-001`).

- **상태·`version` 전제조건**: 없다.
- **멱등성**: 안전한 조회.
- **부수효과**: 없다. KOPIS 동기 호출 0회.

오류

| 코드 | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | `performanceId`가 정수가 아님 |
| `PERFORMANCE_NOT_FOUND` | 404 | 해당 `performance` 행이 없음(아직 적재되지 않은 공연 포함) |

- **요구사항**: PERF-BATCH-001, PERF-BATCH-002, PERF-BATCH-009, PERF-PRICE-003, PERF-SESSION-001, PERF-VERIFY-002

---

## 3. 좌석등급·정가 조회

### GET /api/performances/{performanceId}/seat-grades

매물 등록 폼이 정가 자동 입력 여부를 판정하고 등급 목록을 채우기 위해 호출한다. 상세 조회와 같은 값을 좁은 페이로드로 준다.

- **액터**: 누구나(공개 읽기, 인증 불필요). 판매자 화면이 주 소비자다.
- **소유 조건**: 없다
- **경로 파라미터**: `performanceId`
- **쿼리·헤더·본문**: 없음

요청 예시

```
GET /api/performances/101/seat-grades
```

응답 `200 OK` — 파싱 성공(`PERF-PRICE-004`)

```json
{
  "performanceId": 101,
  "seatGradeParsed": true,
  "faceValueInputRequired": false,
  "grades": [
    { "name": "VIP", "faceValue": 132000 },
    { "name": "R", "faceValue": 110000 },
    { "name": "S", "faceValue": 88000 }
  ]
}
```

응답 `200 OK` — 파싱 실패(`PERF-PRICE-005`)

```json
{
  "performanceId": 209,
  "seatGradeParsed": false,
  "faceValueInputRequired": true,
  "grades": []
}
```

- `grades`는 `performance.seat_grade_prices` 맵을 정가 내림차순, 동액이면 등급명 오름차순으로 펼친 배열이다. 금액은 음이 아닌 정수 KRW다(`PERF-PRICE-002`).
- `faceValueInputRequired`는 `seatGradeParsed`의 부정이며, 폼이 좌석등급·정가 입력칸을 필수로 열지 여부다. 두 값을 함께 주는 이유는 클라이언트가 불리언을 뒤집는 로직을 각자 구현하지 않게 하기 위함이다.
- **파싱 성공 공연에서 폼이 정가 입력칸을 잠그는 것은 표시일 뿐이다.** 서버는 매물 등록 요청에 실린 판매자 정가를 무시하고 저장된 등급 정가를 쓰며, 저장 목록에 없는 등급을 고른 요청은 422다. 이 강제는 `POST /api/listings`(정본: `listing-api.md`)에서 일어난다(`PERF-PRICE-004`).
- **카탈로그에 등급·정가를 직접 넣는 쓰기 경로는 존재하지 않는다.** 등급·정가는 배치의 `pcseguidance` 파싱으로만 채워진다(`PERF-PRICE-001`). 관리자·판매자가 이 경로에 `POST`·`PUT`·`PATCH`를 보내면 `404 NOT_FOUND`다.
- 판매자가 직접 입력한 정가에 대한 사전 검증 엔드포인트도 두지 않는다. 부풀린 정가는 인수 시점에 `FALSE_FACE_VALUE` 사유 분쟁으로 되돌려진다(`PERF-PRICE-006`).
- 재적재로 등급 구성이나 정가가 바뀌어도 이 응답만 바뀌고 이미 등록된 `listing.face_value`는 바뀌지 않는다(`PERF-PRICE-007`).

- **상태·`version` 전제조건**: 없다.
- **멱등성**: 안전한 조회.
- **부수효과**: 없다.

오류

| 코드 | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | `performanceId`가 정수가 아님 |
| `PERFORMANCE_NOT_FOUND` | 404 | 해당 `performance` 행이 없음 |
| `NOT_FOUND` | 404 | 이 경로에 대한 `POST`·`PUT`·`PATCH`·`DELETE` — 등급 직접 입력 기능이 존재하지 않는다 |

- **요구사항**: PERF-PRICE-001, PERF-PRICE-002, PERF-PRICE-003, PERF-PRICE-004, PERF-PRICE-005, PERF-PRICE-006, PERF-PRICE-007

---

## 4. 회차 조회

### GET /api/performances/{performanceId}/sessions

그 공연에 대해 **이미 생성된** 회차 목록을 조회한다. 구매자 에이전트의 회차 조건 선택과 판매자 폼의 기존 회차 제안에 쓴다.

- **액터**: 누구나(공개 읽기, 인증 불필요)
- **소유 조건**: 없다
- **경로 파라미터**: `performanceId`
- **쿼리**:

| 파라미터 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `upcomingOnly` | boolean | `false` | `true`면 `starts_at > now()`(`Asia/Seoul`)인 회차만 |
| `cursor` | string | 없음 | 불투명 커서 |
| `limit` | int | 20 | 최대 100 |

- **정렬**: `starts_at ASC, id ASC`.
- **헤더·본문**: 없음

요청 예시

```
GET /api/performances/101/sessions?upcomingOnly=true&limit=20
```

응답 `200 OK`

```json
{
  "items": [
    { "id": 733, "performanceId": 101, "startsAt": "2026-09-15T19:30:00+09:00" },
    { "id": 741, "performanceId": 101, "startsAt": "2026-09-25T19:30:00+09:00" }
  ],
  "nextCursor": null,
  "hasNext": false
}
```

- **목록은 판매자가 만든 회차의 전부이며 공연의 실제 회차 전부가 아니다.** 배치는 회차를 만들지 않고 `dtguidance`도 파싱하지 않으므로(`PERF-SESSION-001`), 아직 아무도 팔지 않은 회차는 여기에 없다. 회차가 0건인 공연의 응답은 빈 `items`다.
- 지난 회차 행도 삭제되지 않으므로 기본값에서는 함께 반환된다(`PERF-SESSION-006`). 과거 회차를 감추려면 `upcomingOnly=true`를 쓴다. 그 회차를 지목한 기존 매물의 유통 제외는 매물 측 스케줄러 소관이며 `listing-api.md`가 정본이다.
- 재적재로 공연기간이 좁혀져 기간 밖이 된 회차도 그대로 반환된다(`PERF-SESSION-005`의 비소급 규정).

- **상태·`version` 전제조건**: 없다.
- **멱등성**: 안전한 조회.
- **부수효과**: 없다. 회차를 만들지도 지우지도 않는다.

오류

| 코드 | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | 스키마에 없는 쿼리 파라미터, 해석할 수 없는 `cursor`, `performanceId`가 정수가 아님 |
| `VALIDATION_FAILED` | 422 | `limit`이 정수가 아니거나 1 미만·100 초과, `upcomingOnly`가 `true`\|`false`가 아님 |
| `PERFORMANCE_NOT_FOUND` | 404 | 해당 `performance` 행이 없음 |
| `NOT_FOUND` | 404 | 이 경로에 대한 `POST`·`DELETE` — 회차 생성·삭제 엔드포인트는 존재하지 않는다(§1.2, `PERF-SESSION-006`) |

- **요구사항**: PERF-SESSION-001, PERF-SESSION-003, PERF-SESSION-005, PERF-SESSION-006, PERF-SESSION-007

---

## 5. 관리자 API

### GET /api/admin/performance-sync-runs

KOPIS 주간 적재 배치의 실행 기록을 최근 순으로 조회한다. `PERF-BATCH-006`이 요구하는 "관리자가 적재 상태를 확인하는" 유일한 경로다.

- **액터**: `ADMIN`
- **소유 조건**: 없다. 역할이 부족한 접근은 `403 FORBIDDEN`이다.
- **헤더**: `Authorization: Bearer <access-token>`
- **쿼리**: `cursor`, `limit`(기본 20, 최대 100)
- **정렬**: `started_at DESC, id DESC`
- **본문**: 없음

요청 예시

```
GET /api/admin/performance-sync-runs?limit=2
Authorization: Bearer <access-token>
```

응답 `200 OK`

```json
{
  "items": [
    {
      "id": 12,
      "startedAt": "2026-08-24T04:00:00+09:00",
      "finishedAt": "2026-08-24T04:18:37+09:00",
      "attemptedCount": 3,
      "createdCount": 1,
      "updatedCount": 1,
      "skippedCount": 1,
      "budgetExhausted": false,
      "failures": [
        { "kopisId": "PF251099", "reason": "REQUIRED_FIELD_MISSING" }
      ]
    },
    {
      "id": 11,
      "startedAt": "2026-08-17T04:00:00+09:00",
      "finishedAt": "2026-08-17T05:02:11+09:00",
      "attemptedCount": 420,
      "createdCount": 12,
      "updatedCount": 408,
      "skippedCount": 0,
      "budgetExhausted": true,
      "failures": []
    }
  ],
  "nextCursor": null,
  "hasNext": false
}
```

- `budgetExhausted`가 `true`인 실행은 실패가 아니라 정상 종료이며, 그때까지 적재된 공연은 커밋된 상태다. 미처리분은 다음 주간 실행이 이어받는다(`PERF-BATCH-003`).
- 배치가 전부 실패한 실행도 `attemptedCount > 0`, `createdCount = 0`, `updatedCount = 0`으로 남는다. 이 경우에도 사용자 조회·등록은 정상 동작한다(`PERF-BATCH-002`).
- `failures[].reason`은 **분류된 사유 코드**이며 KOPIS 응답 원문을 넣지 않는다(`PERF-BATCH-006`). 값은 `REQUIRED_FIELD_MISSING`, `MALFORMED_RESPONSE`, `KOPIS_CALL_FAILED`, `PERSIST_FAILED` 넷이다.
- 아직 진행 중인 실행은 `finishedAt`이 `null`이다.
- 이 경로는 조회 전용이다. 배치를 수동으로 트리거하는 엔드포인트는 두지 않는다. `PERF-BATCH-007`이 주중 재시도를 금지하고 재시도 주체를 다음 주간 실행 하나로 못박았으므로, 수동 트리거는 그 규정을 우회하는 경로가 된다.

- **상태·`version` 전제조건**: 없다. 조회 전용이다.
- **멱등성**: 안전한 조회.
- **부수효과**: 없다.

오류

| 코드 | HTTP | 발생 조건 |
|---|---|---|
| `UNAUTHENTICATED` | 401 | 토큰 없음·무효 |
| `FORBIDDEN` | 403 | `USER` 역할의 호출 |
| `MALFORMED_REQUEST` | 400 | 스키마에 없는 쿼리 파라미터, 해석할 수 없는 `cursor` |
| `VALIDATION_FAILED` | 422 | `limit`이 정수가 아니거나 1 미만·100 초과 |

- **요구사항**: PERF-BATCH-002, PERF-BATCH-003, PERF-BATCH-005, PERF-BATCH-006, PERF-BATCH-007

---

## 6. 회차 확보 규칙 (매물 등록 트랜잭션 내부 동작)

HTTP 경로가 없는 내부 동작이다. `POST /api/listings`(정본: `listing-api.md`)가 판매자 입력 `performanceId`와 `sessionStartsAt`을 받아 자기 트랜잭션 안에서 아래 순서를 그대로 수행한다. 다른 호출 주체는 없다.

1. **미래 검증** — `sessionStartsAt`이 요청 처리 시점(`Asia/Seoul` 현재 시각)보다 **엄격히 미래**가 아니면 `422 VALIDATION_FAILED`(`code = SESSION_STARTS_AT_NOT_FUTURE`)로 거부하고 회차도 매물도 만들지 않는다. 버퍼를 두지 않는다(`PERF-SESSION-007`).
2. **기간 검증** — `sessionStartsAt`이 `performance.starts_on` 0시부터 `performance.ends_on` 24시까지(`Asia/Seoul`) 밖이면 `422 VALIDATION_FAILED`(`code = SESSION_OUT_OF_PERIOD`)로 거부한다(`PERF-SESSION-005`).
3. **조회** — `(performance_id, starts_at)`로 기존 행을 찾는다. 있으면 그 행을 재사용하고 4로 가지 않는다(`PERF-SESSION-003`).
4. **생성** — 없으면 `INSERT`한다. 유일 제약 `ux_session_performance_starts (performance_id, starts_at)` 위반이 나면 **예외를 잡아 3을 다시 수행해 이긴 행을 재사용**하고 등록을 계속 진행한다. 판매자에게 오류를 노출하지 않으며 최종적으로 행은 정확히 하나다. 분산 락을 두지 않는다(`PERF-SESSION-004`).

부수효과: 3에서 재사용하면 `performance_session` 행 수 변화 0건, 4에서 생성하면 `+1`건이다. 회차 확보는 어떤 경우에도 행을 지우지 않는다(`PERF-SESSION-006`).

두 검증은 **신규 등록 요청에만** 걸린다. 재적재가 공연기간을 좁혀도 기존 회차와 그 회차를 지목한 매물·주문은 아무것도 바뀌지 않고, 시간이 지나 과거가 된 회차 행도 그대로 남는다(`PERF-SESSION-005`·`PERF-SESSION-007`의 비소급 규정).

에이전트 만료 상한이 참조하는 "공연 마지막 회차 시작시각"은 그 공연의 `performance_session.starts_at` 최댓값이다. 회차가 0건인 공연에서는 이 값이 존재하지 않으므로 회차 기반 상한이 계산되지 않고 `AP-REG-003`의 24시간 상한만 적용된다. 0이나 현재 시각 같은 대체값을 쓰지 않는다(`PERF-SESSION-006`). 만료 규칙 자체는 `automatic-purchase-api.md`가 정본이다.

---

## 7. 요구사항 추적성

### 7.1 엔드포인트 → 요구사항

| # | 엔드포인트 | 요구사항 |
|---|---|---|
| 1 | `GET /api/performances` | PERF-BATCH-001, PERF-BATCH-002, PERF-BATCH-008, PERF-BATCH-009 |
| 2 | `GET /api/performances/{performanceId}` | PERF-BATCH-001, PERF-BATCH-002, PERF-BATCH-009, PERF-PRICE-003, PERF-SESSION-001, PERF-VERIFY-002 |
| 3 | `GET /api/performances/{performanceId}/seat-grades` | PERF-PRICE-001, PERF-PRICE-002, PERF-PRICE-003, PERF-PRICE-004, PERF-PRICE-005, PERF-PRICE-006, PERF-PRICE-007 |
| 4 | `GET /api/performances/{performanceId}/sessions` | PERF-SESSION-001, PERF-SESSION-003, PERF-SESSION-005, PERF-SESSION-006, PERF-SESSION-007 |
| 5 | `GET /api/admin/performance-sync-runs` | PERF-BATCH-002, PERF-BATCH-003, PERF-BATCH-005, PERF-BATCH-006, PERF-BATCH-007 |

### 7.2 내부 트리거(엔드포인트 없음)

| 내부 트리거 | 실행 시점 | 하는 일 | 요구사항 |
|---|---|---|---|
| KOPIS 주간 적재 배치 | 앱 서버 `@Scheduled`, `Asia/Seoul` 매주 월요일 04:00. 별도 배치 서버 없음 | 공연 단위 트랜잭션으로 `kopis_id` 기준 upsert. 적재 필드는 공연명·기간·장르·포스터 URL·공연장명·`seatscale`과 `pcseguidance` 파싱 결과뿐이다. 일일 호출 한도 소진 시 정상 종료하고 나머지는 다음 실행이 이어받는다. 실패 항목은 그 공연만 롤백하고 다음 공연으로 계속하며, 주중 재시도 루프를 만들지 않는다. KOPIS가 반환을 멈춘 공연도 삭제·숨김하지 않는다. 실행마다 `performance_sync_run` 1행을 남긴다 | PERF-BATCH-001, PERF-BATCH-002, PERF-BATCH-003, PERF-BATCH-004, PERF-BATCH-005, PERF-BATCH-006, PERF-BATCH-007, PERF-BATCH-008, PERF-BATCH-009 |
| `pcseguidance` 등급·정가 파싱 | 위 배치의 공연별 트랜잭션 안 | 모든 조각이 (등급명, 음이 아닌 정수 KRW) 쌍으로 해석되고 쌍이 1개 이상일 때만 성공. 미해석 조각이 하나라도 남거나 같은 등급명이 다른 금액으로 두 번 나오면 실패. 천 단위 구분자와 `원`을 제거한 뒤 정수 변환하고, 정수가 아니면 미해석으로 본다. 성공이면 `seat_grade_parsed = true`와 등급 맵을, 실패면 `false`와 `{}`를 같은 트랜잭션에서 함께 쓴다. 재적재로 결과가 뒤집히면 두 값도 함께 뒤집는다. 기존 `listing.face_value`는 건드리지 않는다 | PERF-PRICE-001, PERF-PRICE-002, PERF-PRICE-003, PERF-PRICE-007 |
| 회차 확보 | `POST /api/listings` 트랜잭션 안(§6) | 미래 검증 → 기간 검증 → 조회 → 없으면 INSERT, 유일 제약 위반이면 재조회 후 재사용 | PERF-SESSION-002, PERF-SESSION-003, PERF-SESSION-004, PERF-SESSION-005, PERF-SESSION-006, PERF-SESSION-007 |
| KOPIS 응답 필드명 확인 | 구현 착수 전 1회, 수동 | 발급된 키로 `curl "http://kopis.or.kr/openApi/restful/pblprfr/PF251017?service=YOUR_KEY"`를 호출해 `pcseguidance`·`dtguidance`·`seatscale` 필드명을 확인한다. 이름이 다르면 필드 매핑만 고치고 적재 경계와 이 문서의 5개 엔드포인트는 바꾸지 않는다. 등급·정가 필드가 아예 없으면 전 공연을 파싱 실패로 적재해 판매자 직접 입력 경로를 쓴다. 확인 결과와 일일 호출 한도 값을 함께 확정한다 | PERF-VERIFY-001 |

**배치가 하지 않는 일**: `dtguidance`를 파싱·저장하지 않고 회차를 한 건도 만들지 않는다(`PERF-SESSION-001`). 포스터 이미지를 내려받지 않고 URL 문자열만 저장한다(`PERF-BATCH-009`). 회차를 삭제하지 않는다(`PERF-SESSION-006`). 사용자 요청 처리 중에 KOPIS를 호출하는 경로는 어디에도 없다(`PERF-BATCH-001`).

### 7.3 요구사항 → 소비처 (25개 전수)

| 요구사항 | 소비처 |
|---|---|
| PERF-BATCH-001 | 엔드포인트 1·2, KOPIS 주간 적재 배치 |
| PERF-BATCH-002 | 엔드포인트 1·2·5, KOPIS 주간 적재 배치 |
| PERF-BATCH-003 | 엔드포인트 5, KOPIS 주간 적재 배치 |
| PERF-BATCH-004 | KOPIS 주간 적재 배치 |
| PERF-BATCH-005 | 엔드포인트 5, KOPIS 주간 적재 배치 |
| PERF-BATCH-006 | 엔드포인트 5, KOPIS 주간 적재 배치, §1.3 `performance_sync_run` |
| PERF-BATCH-007 | 엔드포인트 5, KOPIS 주간 적재 배치 |
| PERF-BATCH-008 | 엔드포인트 1, KOPIS 주간 적재 배치 |
| PERF-BATCH-009 | 엔드포인트 1·2, KOPIS 주간 적재 배치 |
| PERF-PRICE-001 | 엔드포인트 3, `pcseguidance` 파싱 |
| PERF-PRICE-002 | 엔드포인트 3, `pcseguidance` 파싱 |
| PERF-PRICE-003 | 엔드포인트 2·3, `pcseguidance` 파싱, §1.3 `seat_grade_parsed` |
| PERF-PRICE-004 | 엔드포인트 3, `POST /api/listings`(`listing-api.md`) |
| PERF-PRICE-005 | 엔드포인트 3, `POST /api/listings`(`listing-api.md`) |
| PERF-PRICE-006 | 엔드포인트 3(사전 검증 엔드포인트 부재) |
| PERF-PRICE-007 | 엔드포인트 3, `pcseguidance` 파싱 |
| PERF-SESSION-001 | 엔드포인트 2·4, KOPIS 주간 적재 배치 |
| PERF-SESSION-002 | 회차 확보(§6) |
| PERF-SESSION-003 | 엔드포인트 4, 회차 확보(§6) |
| PERF-SESSION-004 | 회차 확보(§6) 4단계 |
| PERF-SESSION-005 | 엔드포인트 4, 회차 확보(§6) 2단계 |
| PERF-SESSION-006 | 엔드포인트 4, 회차 확보(§6) |
| PERF-SESSION-007 | 엔드포인트 4(`upcomingOnly`), 회차 확보(§6) 1단계 |
| PERF-VERIFY-001 | KOPIS 응답 필드명 확인(구현 착수 전) |
| PERF-VERIFY-002 | 엔드포인트 2(`seatScale` 참고값 노출 한정) |

## 8. 추가 결정

요구사항 문서에 직접 대응 문장이 없어 이 문서에서 확정한 항목이다.

1. **`GET /api/admin/performance-sync-runs`를 둔 근거**: `PERF-BATCH-006`이 실행 기록의 보존과 "관리자는 이 기록으로 적재 상태를 확인한다"를 함께 규정한다. 확인 경로가 DB 직접 조회뿐이면 그 규정이 구현으로 내려가지 않으므로 조회 전용 엔드포인트 하나만 둔다. 배치 수동 실행·재시도 트리거는 `PERF-BATCH-007`이 금지하므로 만들지 않는다.
2. **좌석등급 조회를 상세와 별도 경로로 둔 근거**: 매물 등록 폼은 정가 자동 입력 여부(`PERF-PRICE-004`/`PERF-PRICE-005` 분기) 하나만 필요하고 포스터·기간은 필요 없다. 상세 응답에도 같은 값이 들어 있으므로 두 경로 중 어느 쪽을 써도 값은 동일하며, 불일치가 생길 수 있는 별도 저장소를 만들지 않는다.
3. **공연 목록의 기간 필터 의미**: `startsFrom`·`startsTo`를 시작일 범위가 아니라 **공연 기간과의 겹침**으로 해석한다(`ends_on >= startsFrom`, `starts_on <= startsTo`). 이미 시작해 아직 진행 중인 공연이 "다음 달 볼 공연" 탐색에서 빠지는 것이 사용자 기대에 어긋나기 때문이다.
4. **`upcomingOnly` 기본값을 `false`로 둔 근거**: `PERF-SESSION-006`이 회차를 지우지 않으므로 과거 회차 행이 계속 쌓인다. 다만 지난 회차를 참조하는 기존 주문·분쟁 화면이 회차 정보를 읽어야 하므로 기본 응답에서 감추지 않고, 등록·검색 화면이 `true`를 붙여 거른다.
5. **`failures[].reason` 어휘**: `PERF-BATCH-006`이 "분류된 사유"만 요구하고 목록을 주지 않아 `REQUIRED_FIELD_MISSING`, `MALFORMED_RESPONSE`, `KOPIS_CALL_FAILED`, `PERSIST_FAILED` 넷으로 확정했다. `PERF-BATCH-005`가 실패로 규정한 세 경우(응답 필드 누락, 형식 오류, 개별 호출 실패)에 저장 단계 실패를 더한 집합이다.
