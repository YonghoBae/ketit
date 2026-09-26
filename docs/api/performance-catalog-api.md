# 공연 카탈로그·회차 API 명세

> 파생 원본: `docs/superpowers/specs/2026-08-25-getit-design.md` (§4 정가 규칙, §5 KOPIS 연동, §6 좌석 모델)
> 요구사항: `docs/requirements/performance-catalog-requirements.md` (`PERF-*` 60개)
> ERD: `docs/erd/getit-erd.md` §3.2 `performance`, §3.3 `performance_session`, §3.34 `performance_seat_zone`, §3.35 `performance_view_hide`
> 형식·공통 규약 정본: `docs/api/trade-api.md` §1
> 작성일: 2026-08-27

## 1. 범위와 경계

이 문서가 정의하는 엔드포인트는 정확히 25개다. 공통 규약(인증, 커서 페이지네이션, 시각·금액 표기, 오류 응답 형태, HTTP 상태 코드 규율, 비노출 규칙)은 `docs/api/trade-api.md` §1이 정본이며 여기서 다시 쓰지 않는다.

이 문서가 정본인 것:

- 공연 카탈로그 목록·상세 조회
- 공연의 좌석등급·등급별 정가 조회와 파싱 성공 여부 노출
- 공연의 회차 목록 조회
- 공연 한 건이 자기 회차에 걸린 매물 목록을 여는 경로(`PERF-BROWSE-002`)
- 회차 확보(생성 또는 재사용)가 **엔드포인트가 아니라 매물 등록 내부 동작**이라는 결정과 그 검증·경쟁 규칙
- KOPIS 야간 적재 배치의 주기·멱등성·부분 실패 처리와 그 실행 기록 조회
- 공연별 공식 구역 목록의 조회와 관리자 교체(`PERF-ZONE-*`)
- 포스터 원본을 화면 폭에 맞게 줄여 캐시해 주는 이미지 경로(`PERF-POSTER-*`)

다른 문서가 정본인 것:

- **매물 검색·필터·정렬**은 `docs/api/search-api.md`, **매물 등록·수정**은 `docs/api/listing-api.md`가 정본이다. 이 문서의 공연 목록 조회는 매물 검색이 아니라 카탈로그 탐색이다.
- **§5의 매물 선별·정렬 술어도 `search-api.md`가 정본이다.** `PERF-BROWSE-002`가 "검색과 같은 술어"를 규정하므로 이 문서는 그 술어를 인용만 하고 항목 스키마도 `search-api.md` `GET /api/search/listings`의 `items`를 그대로 쓴다. 같은 매물이 두 경로에서 다른 모양으로 나오면 프론트가 카드를 두 벌 만들게 된다.
- **공연은 검색 필터 항목이 아니다**(`SRCH-FLT-001`). 따라서 `GET /api/search/listings`에 `performanceId`·`sessionId` 파라미터를 추가하지 않는다. 공연을 축으로 한 조회는 §5의 경로 하나뿐이며, 필터 열 항목은 닫힌 집합으로 남는다.
- 결제·정산·에이전트·분쟁은 `docs/api/trade-api.md`가 정본이다. 이 문서는 그 26개 경로를 재정의하지 않는다.

### 1.1 공개 읽기

이 문서의 엔드포인트 25개 중 조회 13개(공연 목록·장르·상세, 좌석등급·좌석 후보·공식 구역, 회차, 공연별 매물, 인기 목록·인기 장르, 임박 공연 목록·달력, 포스터 이미지)는 **공개 읽기**다. `Authorization` 헤더가 없어도 200이며 소유 조건이 없다. 조회 기록·최근 본 공연·찜 9개는 로그인 회원을, §7의 관리자 엔드포인트 3개는 `ADMIN`을 요구한다. 엔드포인트마다 **액터** 줄이 정본이다.

### 1.2 회차 확보를 별도 엔드포인트로 두지 않는 이유

`PERF-SESSION-002`는 회차를 매물 등록 시 판매자가 입력하도록 정하고, `PERF-SESSION-005`·`PERF-SESSION-007`은 검증 실패의 결과를 "**매물 등록의 거부**"로 규정한다. 회차만 먼저 만드는 경로를 열면 매물 없는 고아 회차가 남고(`PERF-SESSION-006`에 따라 삭제되지도 않는다), 그 회차가 에이전트 만료 상한(`AP-REG-003`이 참조하는 마지막 회차 시작시각)을 부풀린다.

따라서 회차 확보는 `POST /api/listings`(정본: `listing-api.md`) 트랜잭션 안에서 수행하는 내부 동작이며, 이 문서 §7의 규칙을 그 트랜잭션이 그대로 따른다. 호출 주체는 매물 등록 서비스 하나뿐이고 외부에 노출되는 HTTP 경로는 없다.

### 1.3 추가 컬럼·테이블

ERD `docs/erd/getit-erd.md`에 없고 이 문서가 요구하는 두 가지다. 관례는 기존 ERD와 동일하다(PK `BIGINT AUTO_INCREMENT`, 시각 `DATETIME(6)`).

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
| `posterUrl` | `performance.poster_url` | KOPIS가 준 URL 문자열 그대로 저장한다(`PERF-BATCH-009`). 화면은 `/api/poster-images`의 크기별 WebP/JPEG 캐시를 사용한다 |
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
| `hasAvailableListings` | boolean | `false` | `true`면 구매 가능한 매물이 1건 이상인 공연만 남긴다(`PERF-BROWSE-001`) |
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
      "endsOn": "2026-09-30",
      "availableListingCount": 3,
      "lowestNormalPrice": 40000,
      "dutchListingCount": 1,
      "lowestUnitPrice": 36000
    },
    {
      "id": 118,
      "title": "레미제라블 앙코르",
      "genre": "뮤지컬",
      "venueName": "예술의전당 오페라극장",
      "posterUrl": null,
      "startsOn": "2026-10-05",
      "endsOn": "2026-10-20",
      "availableListingCount": 0,
      "lowestNormalPrice": null,
      "dutchListingCount": 0,
      "lowestUnitPrice": null
    }
  ],
  "nextCursor": "eyJzdGFydHNPbiI6IjIwMjYtMTAtMDUiLCJpZCI6MTE4fQ==",
  "hasNext": true
}
```

- **상태·`version` 전제조건**: 없다. 조회 전용이며 어떤 행도 바꾸지 않는다.
- **멱등성**: 안전한 조회이므로 `Idempotency-Key`를 받지 않는다.
집계 네 필드는 이 목록 전용이며 §1.4 공연 표현에 속하지 않는다. 상세(`GET /api/performances/{performanceId}`)는 이 필드들을 싣지 않는다 — 상세 화면에는 §5의 매물 목록이 실제 매물과 함께 오므로 집계만 따로 줄 이유가 없다.

| JSON 필드 | 의미 |
|---|---|
| `availableListingCount` | 그 공연의 회차에 걸린 구매 가능 매물 수. `NORMAL`과 `DUTCH`를 합한 값이다. 판정 술어는 `SRCH-FLT-006`과 같다 |
| `lowestNormalPrice` | `NORMAL` 매물의 최저 `listing.price`. `NORMAL` 매물이 0건이면 `null`이며 0이나 정가로 대체하지 않는다(`PERF-BROWSE-001`) |
| `dutchListingCount` | 구매 가능한 `DUTCH` 매물 수 |
| `lowestUnitPrice` | 구매 가능 매물 전체의 **조회 시각 최저 유효단가**. `NORMAL`은 `listing.price`, `DUTCH`는 `listing-api.md` §2.3 계산값이며 식은 검색 정렬(`SRCH-FLT-003`)과 같다. 매물이 0건일 때만 `null`이다. **공연 카드가 적는 가격은 이것이다**(`PERF-BROWSE-001`) |

**`lowestUnitPrice`는 새로고침마다 내려갈 수 있다.** 더치 현재가가 조회 시각의 함수라서다. 예전에는 그 흔들림을 피하려고 `NORMAL` 최저가만 실었는데, 그러면 `DUTCH`만 있는 공연의 카드가 `가격 변동 중`이라고만 적어 "지금 얼마인가"를 답하지 못했다(2026-09-23 개정). `lowestNormalPrice`는 하위 호환으로 남기며, `availableListingCount`가 1 이상인데 `lowestNormalPrice`가 `null`인 조합은 여전히 정상이다 — 그 공연에 `DUTCH` 매물만 있다는 뜻이다.

- **부수효과**: 없다. 요청 처리 중 KOPIS를 호출하지 않으며 GETIT DB만 읽는다(`PERF-BATCH-001`). KOPIS 장애 여부와 무관하게 마지막 성공 적재 스냅샷을 반환한다(`PERF-BATCH-002`). KOPIS가 더 이상 반환하지 않는 공연도 목록에서 사라지지 않는다(`PERF-BATCH-008`).

오류

| 코드 | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | 스키마에 없는 쿼리 파라미터, 해석할 수 없는 `cursor` |
| `VALIDATION_FAILED` | 422 | `limit`이 정수가 아니거나 1 미만·100 초과, `q` 길이 위반, `startsFrom`·`startsTo`가 `YYYY-MM-DD`가 아니거나 `startsFrom > startsTo`, `hasAvailableListings`가 boolean이 아님 |

- **요구사항**: PERF-BATCH-001, PERF-BATCH-002, PERF-BATCH-008, PERF-BATCH-009, PERF-BROWSE-001

### GET /api/performances/genres

적재된 장르와 장르별 공연 수를 돌려준다(`PERF-BROWSE-003`).

- **액터**: 누구나(공개 읽기, 인증 불필요)
- **쿼리**:

| 파라미터 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `hasAvailableListings` | boolean | false | true이면 거래 가능한 매물이 있는 공연만 센다 |

`200 OK`

```json
{
  "items": [
    { "genre": "연극", "performanceCount": 41 },
    { "genre": "서양음악(클래식)", "performanceCount": 33 }
  ]
}
```

| 필드 | 설명 |
|---|---|
| `genre` | KOPIS가 준 문자열 그대로다. **서버가 허용 목록을 갖지 않는다** — 두면 적재된 값과 갈라진다 |
| `performanceCount` | 그 장르의 **공연 수.** 검색의 장르 옵션(`search-api.md`, `SRCH-FLT-010`)은 매물 수를 세므로 같은 장르에 두 숫자가 다른 것이 정상이다. 각 화면의 목록 단위가 달라서이며, 그래야 화면에서 본 숫자가 그 목록의 실제 길이와 맞는다 |

정렬은 공연 수 내림차순, 같으면 장르 이름 오름차순이다. 장르가 비어 있는 공연은 담지 않는다 — 고를 수 없는 항목이다.

`hasAvailableListings`의 판정 술어는 `GET /api/performances`와 **같다**(`SRCH-FLT-006`). 다른 술어를 쓰면 칩에 적힌 건수와 목록 길이가 어긋난다.

**화면이 장르를 하드코딩하지 않게 하려고 만든 경로다.** 마켓 홈 탭이 `콘서트`·`뮤지컬`로 고정돼 있었고 적재분에 그 두 장르가 없어 두 탭이 언제나 빈 목록이었다(S15P21B105-138).

| 상태 | 코드 | 언제 |
|---|---|---|
| 400 | `MALFORMED_REQUEST` | 스키마에 없는 쿼리 파라미터 |
| 422 | `VALIDATION_FAILED` | `hasAvailableListings`가 boolean이 아님 |

- **요구사항**: PERF-BROWSE-003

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

### GET /api/poster-images

`posterUrl`이 가리키는 원본 포스터를 화면 폭에 맞게 줄인 이미지로 돌려준다(`PERF-POSTER-001`). 응답 본문은 JSON이 아니라 이미지 바이트다. 화면의 `<img src>`·`srcset`이 직접 부르는 경로다.

- **액터**: 누구나(공개 읽기, 인증 불필요)
- **소유 조건**: 없다
- **경로 파라미터**: 없음
- **쿼리**:

| 파라미터 | 필수 | 기본값 | 허용값 |
|---|---|---|---|
| `url` | Y | — | `http`·`https` 절대 URL. 호스트가 허용 목록(`getit.poster.allowed-hosts`, 기본 `www.kopis.or.kr`·`kopis.or.kr`, 대소문자 무시)에 있어야 하고, 사용자 정보·포트 지정이 없어야 한다 |
| `width` | N | `320` | `96`·`160`·`240`·`320`·`480`·`640`·`960` 중 하나 |
| `format` | N | `webp` | `webp`, `jpeg`(`jpg`도 받으며 `jpeg`와 같은 변형이다). 대소문자 무시 |

- **헤더·본문**: 없음. `If-None-Match`를 보낼 수 있다

요청 예시

```
GET /api/poster-images?url=http%3A%2F%2Fwww.kopis.or.kr%2Fupload%2FpfmPoster%2FPF_PF251017_260801_120000.gif&width=320&format=jpeg
```

응답 `200 OK`

```
Content-Type: image/jpeg
Cache-Control: max-age=2592000, public, immutable
ETag: "3f1c…(64자리 16진수)"

<이미지 바이트>
```

- `Content-Type`은 `format`이 `webp`면 `image/webp`, `jpeg`·`jpg`면 `image/jpeg`다.
- **폭은 늘리지 않는다.** 원본이 요청 폭보다 좁으면 원본 폭으로 만들고, 높이는 원본 비율을 따른다. 투명 영역은 흰 배경으로 채운다.
- **ETag는 정규화한 원본 URL·폭·형식에서 나온 SHA-256이다**(`PERF-POSTER-002`). 이미지 내용의 해시가 아니다. 같은 요청이면 언제나 같은 값이고, `If-None-Match`가 일치하면 `304 Not Modified`다. KOPIS 주소는 `http://`·`https://`, `www.` 유무와 관계없이 `http://www.kopis.or.kr/…`로 모은 뒤 키를 만든다 — 표기만 다른 같은 파일은 같은 변형이다.
- 원본은 URL당 한 번만 받는다. 연결 4초·응답 12초 제한, 리다이렉트를 따라가지 않고, 원본은 `getit.poster.max-source-bytes`(기본 20MiB) 이하, 화소 5,000만 이하여야 한다. 허용 호스트가 KOPIS(`www.kopis.or.kr`·`kopis.or.kr`)이고 `url`이 `https`면 서버가 원본을 받는 요청만 `http`로 바꾼다 — 배포 JVM이 KOPIS의 TLS 인증서 체인 검증에 실패하기 때문이다. 브라우저가 부르는 이 경로는 그대로 HTTPS다.
- 원본을 받지 못하거나 이미지로 해석하지 못하면 이 요청만 `502`이며 공연 목록·상세는 영향을 받지 않는다(`PERF-POSTER-003`). 이미지로 읽히지 않는 원본은 저장하지 않으므로 다음 요청이 다시 받는다. 화면은 이때 원본 URL로 다시 그린다.
- 디스크 캐시는 `getit.poster.max-cache-bytes`(기본 2GiB)를 넘으면 오래 안 쓴 파일부터 80%까지 지운다. 지워진 변형은 다음 요청 때 다시 만들며 ETag는 같다.
- 스키마에 없는 쿼리 파라미터는 검사하지 않고 무시한다.
- **`format` 기본값은 `webp`지만 지금 화면은 `jpeg`만 요청한다.** 사전 생성(§8.2, `PERF-POSTER-004`)도 그래서 JPEG 320·480·640을 만든다.

- **상태·`version` 전제조건**: 없다.
- **멱등성**: 안전한 조회. 결과가 캐시에 없을 때 처음 한 번만 원본을 받고 변형을 만든다.
- **부수효과**: 캐시에 없으면 원본 파일(`<cache-dir>/original/…`)과 변형 파일(`<cache-dir>/<키 앞 2자>/<키>.<webp|jpg>`)을 디스크에 쓴다. DB 변경은 없다. KOPIS OpenAPI 호출 0회.

오류

| 코드 | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | `url` 누락 |
| `VALIDATION_FAILED` | 422 | `width`가 정수가 아님(`fieldErrors[].code = INVALID_TYPE`). URL로 해석할 수 없는 `url`(`url`·`INVALID_FORMAT`), 허용 목록 밖 호스트·`http`/`https` 밖 스킴·사용자 정보·포트가 든 `url`(`url`·`HOST_NOT_ALLOWED`), 허용 집합 밖 `width`(`width`·`WIDTH_NOT_SUPPORTED`), `webp`·`jpeg`·`jpg` 밖 `format`(`format`·`FORMAT_NOT_SUPPORTED`). 세 칸을 한 번에 검사해 틀린 칸을 모두 싣는다 |
| `POSTER_SOURCE_UNAVAILABLE` | 502 | 원본 연결 실패·시간 초과, 2xx가 아닌 응답, 빈 본문, 크기 상한 초과, 이미지로 해석 불가, 화소 상한 초과 |
| `INTERNAL_ERROR` | 500 | 캐시 디스크 쓰기·읽기 실패, 인코더 없음 |

- **요구사항**: PERF-POSTER-001, PERF-POSTER-002, PERF-POSTER-003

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

### GET /api/performances/{performanceId}/seat-options

자동구매 등록 화면이 층·구역 조건의 **후보 목록**을 받는다(`AP-REG-009`). 구매자는 여기 없는 값을 조건으로 걸 수 없다.

- **액터**: 누구나(공개 읽기, 인증 불필요)
- **소유 조건**: 없다
- **경로 파라미터**: `performanceId`
- **쿼리·헤더·본문**: 없음

요청 예시

```
GET /api/performances/101/seat-options
```

응답 `200 OK`

```json
{
  "performanceId": 101,
  "floors": [
    { "value": 1, "count": 12 },
    { "value": 2, "count": 3 }
  ],
  "zones": [
    { "value": "A구역", "count": 7 },
    { "value": "플로어", "count": 5 }
  ]
}
```

- 집계 대상은 그 공연의 회차에 걸린 `status = AVAILABLE`이고 `deleted_at IS NULL`인 매물뿐이다. `GET /api/performances/{performanceId}/listings`와 같은 모집단이다.
- `floors`는 `listing.floor`가 non-null인 행을, `zones`는 `listing.zone`이 non-null이고 빈 문자열이 아닌 행을 값별로 센다. **`zones[].value`는 판매자 표기 그대로이며 정규화하지 않는다** — 위 예시의 `A구역`·`플로어`처럼 공연장마다 모양이 다르고, 에이전트 조건이 이 문자열과 정확히 일치로 대조하므로(`trade-api.md` §3.2) 여기서 다듬으면 고른 값이 원래 매물에 안 걸린다. **`floors`는 2026-09-23부터 고를 값이 아니라 참고값이다** — 에이전트의 층 조건이 복수 선택에서 범위로 바뀌어 이 집계에 매이지 않는다(`AP-REG-009`). 화면은 "지금 올라온 매물은 1·2층"처럼 범위를 정할 근거로만 쓰고, 이 배열이 비어도 층 칸을 지우지 않는다. 두 축은 **서로 독립**이다 — 층을 고르면 구역이 줄어드는 연쇄 집계(`SRCH-OPT-004`)를 하지 않는다. 에이전트는 아직 오지 않은 매물을 기다리는 것이라, 지금 매물의 조합으로 선택지를 막으면 미래 매물을 미리 배제한다.
- 정렬은 `floors`가 값 오름차순, `zones`가 건수 내림차순 뒤 값 오름차순이다.
- 매물이 없으면 두 배열 모두 `[]`다. 공연 자체가 없으면 404다 — 빈 목록과 없는 공연은 다르다.
- `count`는 **지금 몇 건인지**일 뿐 조건의 의미가 아니다. 0건인 값은 애초에 나오지 않고, 고른 뒤 그 매물이 팔려도 에이전트 조건은 그대로 남는다(`AP-REG-009`). 검색 필터의 `clearedSelections`(`SRCH-OPT-005`)에 해당하는 자동 해제가 여기엔 없다.
- 좌석등급은 이 경로에 없다. 등급은 매물이 아니라 KOPIS 카탈로그에서 오므로 `seat-grades`가 정본이다.

- **상태·`version` 전제조건**: 없다.
- **멱등성**: 안전한 조회.
- **부수효과**: 없다.

오류

| 코드 | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | `performanceId`가 정수가 아님 |
| `PERFORMANCE_NOT_FOUND` | 404 | 해당 `performance` 행이 없음 |

- **요구사항**: AP-REG-009

### GET /api/performances/{performanceId}/seat-zones

매물 등록 폼이 관리자가 정한 **공식 구역** 목록을 받는다(`PERF-ZONE-002`). 목록이 있으면 폼은 그것을 구역 선택지로 내놓고, 목록에 없는 구역은 직접 입력으로 받는다(`PERF-ZONE-003`).

- **액터**: 누구나(공개 읽기, 인증 불필요). 매물 등록 폼(판매자)이 주 소비자다.
- **소유 조건**: 없다
- **경로 파라미터**: `performanceId`
- **쿼리·헤더·본문**: 없음

요청 예시

```
GET /api/performances/403/seat-zones
```

응답 `200 OK`

```json
{
  "performanceId": 403,
  "zones": ["R석", "S석", "VIP석"]
}
```

- `zones`는 `performance_seat_zone.name`을 `display_order` 오름차순으로 펼친 배열이다. 순서는 관리자가 저장한 순서 그대로다.
- **매물과 무관하다.** 매물이 0건인 공연에도 목록이 있을 수 있고, 매물에 쓰인 구역을 긁어 세는 `seat-options`(`AP-REG-009`)와 다른 축이다. 그래서 `count`가 없다.
- 등록된 목록이 없으면 `zones`는 `[]`다. 공연 자체가 없으면 404다 — 빈 목록과 없는 공연은 다르다.
- **폼의 선택지 우선순위**(`PERF-ZONE-003`): 이 배열이 비어 있지 않으면 이것을, 비어 있으면 `seat-options`의 `zones`를 선택지로 내놓는다. 둘 다 비었거나 판매자가 `목록에 없어요`를 고르면 직접 입력칸을 연다. 서버는 `POST /api/listings`에서 공식 목록 밖의 `zone`을 거부하지 않는다 — 구역 검증은 `LIST-REG-004`가 정본이다(`listing-api.md`).
- 자동구매 등록 화면은 이 경로를 부르지 않는다. 그 화면의 구역 후보는 `seat-options`다.

- **상태·`version` 전제조건**: 없다.
- **멱등성**: 안전한 조회.
- **부수효과**: 없다.

오류

| 코드 | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | `performanceId`가 정수가 아님 |
| `PERFORMANCE_NOT_FOUND` | 404 | 해당 `performance` 행이 없음 |

- **요구사항**: PERF-ZONE-002, PERF-ZONE-003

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

## 5. 공연별 매물 조회

### GET /api/performances/{performanceId}/listings

그 공연의 회차에 걸린 구매 가능 매물을 조회한다. 공연 상세 화면이 "이 공연의 매물"을 여는 경로다.

- **액터**: 누구나(공개 읽기, 인증 불필요)
- **소유 조건**: 없다
- **경로 파라미터**: `performanceId` — `performance.id`
- **헤더·본문**: 없음
- **쿼리**:

| 파라미터 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `sessionId` | int | 없음 | 그 공연의 회차 하나로 더 좁힌다. 이 공연에 속하지 않는 회차 id면 422 |
| `seatGrade` | string | 없음 | 좌석 등급 하나로 더 좁힌다. `listing.seat_grade`와 정확히 일치(대소문자 구분)하는 매물만 남기며 `sessionId`와 함께 걸 수 있다. 1~30자이고 빈 값·30자 초과는 422. 매물이 없는 등급은 오류가 아니라 빈 `items` |
| `cursor` | string | 없음 | 불투명 커서 |
| `limit` | int | 20 | 최대 100 |

**필터는 이 넷뿐이다.** 좌석유형·층·구역·앞번호 상한·수량·연석·거래방식·장르는 여기 두지 않는다. 그것들은 `GET /api/search/listings`의 필터 집합이고, 같은 조건을 두 경로에 두면 반드시 갈라진다. 조건을 더 걸어야 하는 구매자는 검색으로 가며, 검색어에 공연명을 넣는 경로가 `SRCH-FLT-009`로 이미 열려 있다.

`sessionId`·`seatGrade`를 예외로 둔 이유는 둘 다 공연에 종속된 축이기 때문이다. 회차는 그 공연의 회차이고, 등급 이름은 그 공연의 등급 목록(`seat_grade_prices`, 판매 등록이 등급을 고르는 목록)에서 나온다. 공연이 이미 경로로 고정돼 있어 두 파라미터는 `SRCH-FLT-001`이 배제한 "공연 선택 드롭다운"에 해당하지 않는다(`PERF-BROWSE-002`). 등급은 하나만 받는다 — 공연 상세가 한 번에 한 등급을 고르고, 여러 등급을 묶는 조건은 검색의 `seatGrades`가 맡는다. 화면이 받은 목록을 스스로 등급으로 거르지 않는 이유는 목록이 페이지로 오기 때문이다 — 첫 페이지만 거르면 뒤 페이지의 그 등급 매물이 빠진다.

커서는 정렬 키만 담는다. 다음 페이지를 받을 때도 같은 `sessionId`·`seatGrade`를 다시 실어야 같은 목록이 이어진다.

- **선별**: `SRCH-FLT-006`. `listing.status = 'AVAILABLE'`이고 `deleted_at IS NULL`인 매물만. 이 문서가 술어를 다시 정의하지 않는다.
- **정렬**: `SRCH-FLT-002`와 `SRCH-FLT-003`. 낮은가격순이며 `DUTCH`는 저장된 컬럼이 아니라 조회 시각 기준 계산식으로 자리를 잡는다. 동가 처리(판매자 `review_score` 내림차순 → `listing.id` 오름차순)도 같다.
- **대상 범위**: `listing.session_id`가 그 공연의 회차를 가리키는 매물. 매물은 공연을 직접 참조하지 않으므로 공연 축은 `performance_session`을 거쳐 결정된다.

요청 예시

```
GET /api/performances/88/listings?sessionId=341&seatGrade=VIP&limit=20
```

응답 `200 OK`

`items`의 각 원소는 `search-api.md` `GET /api/search/listings`의 `items` 스키마와 **필드 단위로 동일하다.** 여기 다시 적지 않으며, 필드가 늘거나 줄면 그 문서가 정본이다. 응답 봉투도 같은 `items`·`nextCursor`·`hasNext`이며, `clearedSelections`만 없다 — 자동 해제할 필터 선택이 애초에 없기 때문이다(`SRCH-OPT-005`는 필터 옵션 경로의 규칙이다).

```json
{
  "items": [
    {
      "listingId": 5120,
      "type": "DUTCH",
      "performanceId": 88,
      "performanceTitle": "아이유 콘서트 : The Golden Hour",
      "genre": "대중음악",
      "sessionId": 341,
      "sessionStartsAt": "2026-09-12T19:00:00+09:00",
      "venueName": "올림픽공원 KSPO DOME",
      "seatType": "RESERVED",
      "seatGrade": "VIP",
      "floor": 1,
      "zone": "A",
      "rowNo": "12",
      "quantity": 2,
      "sellerAttestedAdjacent": true,
      "delivery": ["PIN", "ONSITE"],
      "unitPrice": 82000,
      "faceValue": 110000,
      "negotiable": false,
      "status": "AVAILABLE",
      "version": 0,
      "createdAt": "2026-09-08T10:22:31+09:00"
    }
  ],
  "nextCursor": null,
  "hasNext": false
}
```

- **매물이 0건인 공연의 응답은 빈 `items`이며 404가 아니다.** 공연 자체는 존재하기 때문이다. 존재하지 않는 `performanceId`만 404다.
- **상태·`version` 전제조건**: 없다. 조회 시점에 구매 가능한 행만 읽는다.
- **멱등성**: 안전한 조회이므로 `Idempotency-Key`를 받지 않는다.
- **부수효과**: 없다. DB 쓰기·알림·외부 호출이 모두 없다.

오류

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | 스키마에 없는 쿼리 파라미터(`seatGrades`·`quantity` 등 검색 전용 필터 포함), 해석할 수 없는 `cursor` |
| `VALIDATION_FAILED` | 422 | `limit`이 정수가 아니거나 1 미만·100 초과, `sessionId`가 정수가 아니거나 그 공연에 속하지 않음, `seatGrade`가 비었거나 30자 초과 |
| `NOT_FOUND` | 404 | `performanceId`에 해당하는 공연이 없음 |
| `INTERNAL_ERROR` | 500 | 그 외 서버 실패 |

`sessionId`가 다른 공연의 회차일 때 404가 아니라 422인 이유: 경로가 지목한 리소스(공연)는 존재하고, 잘못된 것은 스키마에 있는 필드의 값이다. 루트 `CLAUDE.md`가 인용하는 오류 규약(`escrow-order-requirements.md` §1.2)의 "값 부적합 422"에 해당한다.

- **요구사항**: PERF-BROWSE-002, SRCH-FLT-002, SRCH-FLT-003, SRCH-FLT-006

---

## 6. 조회 기록·인기·찜 API

### POST /api/performances/{performanceId}/views

공연을 보았다는 사실을 기록한다 — 화면은 공연 상세와 그 공연의 매물(티켓) 상세를 열 때 부르며, 매물 상세에서는 그 매물의 `performanceId`를 싣는다. 인기 목록의 유일한 근거이자 본인의 최근 본 공연이다(`PERF-VIEW-001`·`PERF-VIEW-003`).

- **액터**: 로그인 회원
- **소유 조건**: 없다. 자기 조회만 기록되며 본문에 회원을 싣지 않는다 — 회원은 토큰에서 온다
- **경로 파라미터**: `performanceId`
- **본문**: 없다

`204 No Content` — 기록했거나, 한 시간 창 안의 중복이라 새로 기록하지 않았다.

**중복 여부를 응답으로 알리지 않는다.** 호출자가 그 사실로 할 일이 없고, 알려 주면 창 길이를 재는 데 쓸 수 있다.

**최근 본 목록에서 지운 공연이면 목록에 되돌린다**(`PERF-VIEW-008`). 한 시간 창 판정보다 먼저 그 공연의 `performance_view_hide` 행을 지우므로, 창 안의 중복이라 조회 행을 만들지 않는 요청도 공연을 목록에 되돌린다.

| 상태 | 코드 | 언제 |
|---|---|---|
| 401 | `UNAUTHENTICATED` | 토큰이 없거나 만료 |
| 404 | `PERFORMANCE_NOT_FOUND` | 그 공연이 없다 |

**비로그인 조회는 기록하지 않는다**(`PERF-VIEW-001`). 화면은 로그인 상태에서만 이 요청을 보낸다.

### GET /api/performances/popular

최근 24시간에 조회한 회원이 많은 공연을 순서대로 돌려준다(`PERF-VIEW-002`). 지금 거래 가능한 매물이 하나 이상 있는 공연만 담으며, **회차가 이미 시작한 매물은 세지 않는다** — 스케줄러가 비활성하기 전이라도 조회 시점에 회차 시각을 직접 본다. 장르로 좁힐 수 있다(`PERF-VIEW-005`).

- **액터**: 누구나(공개 읽기, 인증 불필요)
- **쿼리**:

| 파라미터 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `limit` | int | 5 | 최대 20 |
| `genre` | string | 없음 | 장르. 생략하면 전체. 값 검증은 하지 않으며 없는 장르는 빈 목록이다 |

`200 OK`

```json
{
  "items": [
    {
      "performanceId": 7,
      "title": "황세현 첫번째 단독 콘서트",
      "genre": "대중음악",
      "venueName": "연남스페이스",
      "posterUrl": "https://www.kopis.or.kr/upload/pfmPoster/PF_PF300895_260914_163258.jpg",
      "startsOn": "2026-12-01",
      "endsOn": "2026-12-31",
      "viewerCount": 90,
      "listingCount": 12,
      "dutchListingCount": 3,
      "lowestNormalPrice": 38000,
      "lowestUnitPrice": 36689
    }
  ],
  "windowHours": 24
}
```

| 필드 | 설명 |
|---|---|
| `viewerCount` | 최근 24시간에 그 공연을 조회한 **회원 수**. 한 회원이 몇 번을 보든 1이다(`PERF-VIEW-002`). **로그인 회원의 조회만 센 값이다**(`PERF-VIEW-001`) |
| `listingCount` | 지금 거래 가능한 매물 수 |
| `startsOn` · `endsOn` | 공연 기간. 카드의 기간 줄 |
| `dutchListingCount` | 자동인하 매물 수. 카드의 배지 |
| `lowestNormalPrice` | NORMAL 매물의 최저 단가. NORMAL 매물이 없으면 `null`(`PERF-BROWSE-001`) |
| `lowestUnitPrice` | 더치 매물의 조회 시점 계산값을 포함한 최저 유효단가(`listing-api.md` §2.3). **공연 카드가 적는 값은 이것이다**(`PERF-BROWSE-001`). 이 목록은 매물 있는 공연만 담으므로 늘 값이 있다 |
| `windowHours` | 집계 창. 화면이 "최근 24시간"을 문구로 쓸 수 있게 응답이 직접 알려준다 |

**거래 가능한 매물이 없는 공연은 담지 않는다**(`PERF-VIEW-002`). 조회가 많아도 살 수 없으면 목록이 쓸모없다.

**순위 변동을 돌려주지 않는다.** 이전 순위를 저장해야 계산할 수 있고, 지금 그 저장을 두지 않는다. 화면도 `2계단 상승` 같은 표시를 하지 않는다.

**시간 감쇠·전환율·급상승 가중치가 없다.** 창 하나와 순서 하나뿐이다 — 근거 없는 가중치를 규범에 박지 않는다(`PERF-VIEW-002`).

**`genre`는 서버에서 거른다**(`PERF-VIEW-005`). 상한이 20건이라 클라이언트가 전체 목록을 받아 거르면 그 장르가 상위 20건 안에 없을 때 화면이 통째로 빈다.

### GET /api/performances/popular/genres

인기 순위에 오른 공연이 있는 장르와 그 공연 수를 돌려준다(`PERF-VIEW-006`).

- **액터**: 누구나(공개 읽기, 인증 불필요)
- **쿼리**: 없다. 스키마에 없는 파라미터는 `400 MALFORMED_REQUEST`다

`200 OK`

```json
{
  "items": [
    { "genre": "뮤지컬", "performanceCount": 3 },
    { "genre": "연극", "performanceCount": 1 }
  ]
}
```

| 필드 | 설명 |
|---|---|
| `genre` | KOPIS가 준 문자열 그대로. 이 서버가 허용 목록을 두지 않는다 |
| `performanceCount` | 그 장르에서 순위에 오른 **공연 수**. `GET /api/performances/genres`와 같은 단위이고, 순위의 정렬 축인 `viewerCount`가 아니다 |

정렬은 `performanceCount` 내림차순 → `genre` 오름차순이다.

**`GET /api/performances/genres`와 축이 다르다.** 그쪽은 적재된 공연(선택적으로 거래 가능한 매물이 있는 공연)을 세고, 이쪽은 **순위에 실제로 오른 공연**만 센다. 화면의 장르 탭을 이 목록으로 만들면 뜨는 탭마다 결과가 있다 — `GET /api/performances/popular`에 `genre`를 넣었을 때 빈 목록이 나오지 않는다. 창 길이와 포함 조건은 `PERF-VIEW-002` 그대로다.

---

### GET /api/performances/lastcall

공연일이 가까운 회차를 이른 것부터 돌려준다(`PERF-LAST-001`). 구매 가능 매물이 없는 회차는 빼고(`PERF-LAST-002`), 회차별 집계는 `PERF-BROWSE-001`과 같은 술어로 센다(`PERF-LAST-005`).

- **액터**: 누구나(공개 읽기, 인증 불필요)
- **쿼리**:

| 파라미터 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `from` | `YYYY-MM-DD` | Y | — | `Asia/Seoul` 기준 날짜. 이 날짜 이상의 회차(`PERF-LAST-003`) |
| `to` | `YYYY-MM-DD` | N | 없음 | 상한. 생략하면 상한 없음. `from <= to` |
| `cursor` | string | N | 없음 | 이전 응답의 불투명 커서 |
| `limit` | int | N | 20 | 1~100(`PERF-LAST-004`) |

`200 OK`

```json
{
  "items": [
    {
      "performanceId": 3228,
      "sessionId": 8801,
      "sessionStartsAt": "2026-10-07T14:00:00+09:00",
      "title": "현대카드 슈퍼콘서트 28, 위켄드 (The Weeknd)",
      "genre": "대중음악",
      "venueName": "고양종합운동장 주경기장",
      "posterUrl": "https://www.kopis.or.kr/upload/pfmPoster/PF_PF300895_260914_163258.jpg",
      "listingCount": 3,
      "dutchListingCount": 1,
      "lowestNormalPrice": 97000,
      "lowestUnitPrice": 88000,
      "maxDiscountRate": 33,
      "viewerCount": 41
    }
  ],
  "nextCursor": "eyJ...",
  "hasNext": true
}
```

| 필드 | 설명 |
|---|---|
| `sessionStartsAt` | 그 회차 시작 시각. 카드의 시각 줄이자 정렬 키다 |
| `listingCount` | 그 **회차**의 구매 가능 매물 수. 공연 전체가 아니다 |
| `dutchListingCount` | 그 회차의 자동인하 매물 수 |
| `lowestNormalPrice` | 그 회차 `NORMAL` 매물의 최저 공개가. `NORMAL`이 없으면 `null`(`PERF-BROWSE-001`) |
| `lowestUnitPrice` | 그 회차의 조회 시각 최저 유효단가. 더치 현재가를 포함하며 식은 `GET /api/performances`의 같은 필드와 같다. 카드가 적는 가격이다(`PERF-LAST-006`) |
| `maxDiscountRate` | 그 회차 매물 중 정가 대비 가장 큰 할인율(정수 %, 버림). 매물마다 조회 시각의 유효단가로 `listing-api.md` §2.3의 `discountRate`를 계산해 최댓값을 취한다(`PERF-LAST-006`) |
| `viewerCount` | 최근 24시간에 그 **공연**을 조회한 회원 수. `GET /api/performances/popular`의 같은 이름 필드와 같은 창·같은 셈이다(`PERF-VIEW-002`). 같은 공연의 회차는 같은 값이다 |

**행 순서는 여전히 `(sessionStartsAt, sessionId)`다**(`PERF-LAST-001`). 화면은 같은 시각의 회차를 `viewerCount`, 같으면 `maxDiscountRate` 순으로 다시 늘어세우지만, 두 값 모두 조회 시각의 함수라 커서 키가 될 수 없어 서버 정렬에 넣지 않는다.

| 오류 코드 | HTTP | 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | 스키마에 없는 쿼리 파라미터, 해석할 수 없는 `cursor` |
| `VALIDATION_FAILED` | 422 | `from` 누락, 잘못된 날짜 형식, `from > to`, `limit`이 1~100 밖이거나 비정수 |

### GET /api/performances/lastcall/calendar

달력 칸에 적을 밀도만 돌려준다(`PERF-LAST-007`).

- **액터**: 누구나(공개 읽기, 인증 불필요)
- **쿼리**:

| 파라미터 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `from` | `YYYY-MM-DD` | Y | `Asia/Seoul` 기준 |
| `to` | `YYYY-MM-DD` | Y | `from <= to`. 최대 92일 |

`200 OK`

```json
{ "days": [{ "date": "2026-10-05", "performanceCount": 1 }, { "date": "2026-10-07", "performanceCount": 2 }] }
```

| 필드 | 설명 |
|---|---|
| `performanceCount` | 그 날짜의 distinct 회차 수. 같은 날짜로 목록을 조회했을 때의 총 행 수와 같다(`PERF-LAST-007`) |

회차가 0건인 날짜는 배열에서 생략한다. `cursor`·`limit`을 받지 않는다 — 최대 92행이라 페이지를 나누지 않는다.

| 오류 코드 | HTTP | 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | 스키마에 없는 쿼리 파라미터(`cursor`·`limit` 포함) |
| `VALIDATION_FAILED` | 422 | `from`·`to` 누락, 잘못된 날짜 형식, `from > to`, 범위가 92일 초과 |

### GET /api/performances/viewed

본인이 최근에 본 공연을 최근 순으로 돌려준다(`PERF-VIEW-004`). 커서 페이지다(`PERF-VIEW-007`).

- **액터**: 로그인 회원
- **소유 조건**: 본인 것만 본다. 회원은 토큰에서 오며 쿼리로 다른 회원을 지목할 수 없다
- **쿼리**:

| 파라미터 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cursor` | string | — | 이전 응답의 `nextCursor`. 생략하면 첫 페이지 |
| `limit` | int | 20 | 1~50 |

순서는 공연마다의 **가장 최근** 조회 시각, 같으면 공연 식별자이며 둘 다 내림차순이다. 커서는 앞 페이지 마지막 줄의 그 두 값이고, 한 공연의 옛 조회 행으로 자르지 않는다 — 최근에 다시 본 공연이 뒤 페이지에서 옛 시각으로 한 번 더 나오게 된다(`PERF-VIEW-007`). 응답 모양은 공통 커서 페이지다(`trade-api.md` §1.3).

`200 OK`

```json
{
  "items": [
    {
      "id": 7,
      "title": "황세현 첫번째 단독 콘서트",
      "genre": "대중음악",
      "venueName": "연남스페이스",
      "posterUrl": "https://www.kopis.or.kr/upload/pfmPoster/PF_PF300895_260914_163258.jpg",
      "startsOn": "2026-10-02",
      "endsOn": "2026-10-02",
      "availableListingCount": 12,
      "lowestNormalPrice": 36689,
      "dutchListingCount": 1,
      "lowestUnitPrice": 34000,
      "viewedAt": "2026-09-17T10:10:00Z",
      "wished": true
    }
  ],
  "nextCursor": "eyJjcmVhdGVkQXQiOiIyMDI2LTA5LTE3VDE5OjEwOjAwKzA5OjAwIiwiaWQiOjd9",
  "hasNext": true
}
```

| 필드 | 설명 |
|---|---|
| `viewedAt` | 그 공연을 **가장 최근에** 본 시각. 한 시간 창 때문에 행이 여럿이어도 목록은 공연당 한 줄이다(`PERF-VIEW-004`) |
| `availableListingCount`·`lowestNormalPrice`·`dutchListingCount`·`lowestUnitPrice` | 공연 목록(`GET /api/performances`)의 같은 이름 필드와 **같은 값, 같은 판정**이다(`PERF-BROWSE-001`). 필드 이름까지 맞춘 것은 화면이 카드 컴포넌트를 공유하기 때문이다 |
| `wished` | 그 공연을 찜했는지. 목록에서 바로 하트를 그릴 수 있게 싣는다 |
| `nextCursor` | 다음 페이지 커서. 불투명 문자열이며 `hasNext = false`면 `null`이다 |
| `hasNext` | 다음 페이지가 있는지 |

| 상태 | 코드 | 언제 |
|---|---|---|
| 400 | `MALFORMED_REQUEST` | 스키마에 없는 쿼리 파라미터, 또는 해석할 수 없는 `cursor` |
| 401 | `UNAUTHENTICATED` | 토큰이 없거나 만료 |
| 422 | `VALIDATION_FAILED` | `limit`이 정수가 아니거나 1 미만·50 초과 |

**회원이 지운 공연은 담지 않는다**(`PERF-VIEW-008`). 페이지를 자르기 전에 빼므로 마지막 페이지가 아니면 페이지가 짧아지지 않고, 커서는 그대로 조회 시각에 걸리므로 순회 중에 지워도 겹치거나 건너뛰는 공연이 없다. 지우는 경로는 아래 두 개이며 조회 기록 자체는 지우지 않는다 — 같은 기록이 인기 순위의 근거다.

- **요구사항**: PERF-VIEW-004, PERF-VIEW-007, PERF-VIEW-008, PERF-BROWSE-001

### DELETE /api/performances/viewed/{performanceId}

최근 본 목록에서 그 공연을 뺀다(`PERF-VIEW-008`). 조회 기록은 지우지 않으므로 인기 순위와 임박 공연의 조회 회원 수는 바뀌지 않는다.

- **액터**: 로그인 회원
- **소유 조건**: 본인 목록만 바뀐다. 대상은 토큰의 회원과 경로의 공연으로 정해진다
- **경로 파라미터**: `performanceId`
- **본문**: 없다

`204 No Content` — 뺐거나, 이미 뺀 상태였거나, 본 적이 없는 공연이다. **없는 공연도 404가 아니라 204다** — 찜 해제(`DELETE /api/performances/{performanceId}/wish`)와 달리 이 경로는 공연이 아니라 본인 목록의 한 줄을 다루고, 목록에 없다는 결과가 요청과 같다. 멱등하다.

그 공연을 다시 보면(`POST /api/performances/{performanceId}/views`) 목록에 다시 나온다.

| 상태 | 코드 | 언제 |
|---|---|---|
| 400 | `MALFORMED_REQUEST` | `performanceId`가 정수가 아니다 |
| 401 | `UNAUTHENTICATED` | 토큰이 없거나 만료 |

- **요구사항**: PERF-VIEW-008

### DELETE /api/performances/viewed

최근 본 목록을 전부 비운다(`PERF-VIEW-008`). 그 순간까지 본 공연 모두를 목록에서 빼며, 조회 기록은 지우지 않는다.

- **액터**: 로그인 회원
- **소유 조건**: 본인 목록만 바뀐다
- **본문**: 없다

`204 No Content` — 비웠거나 이미 비어 있었다. 멱등하다. 그 뒤에 본 공연은 목록에 나오고, 지운 공연도 다시 보면 돌아온다.

| 상태 | 코드 | 언제 |
|---|---|---|
| 400 | `MALFORMED_REQUEST` | 쿼리 파라미터가 있다 |
| 401 | `UNAUTHENTICATED` | 토큰이 없거나 만료 |

- **요구사항**: PERF-VIEW-008

### PUT /api/performances/{performanceId}/wish

그 공연을 찜한다(`PERF-WISH-001`).

- **액터**: 로그인 회원
- **경로 파라미터**: `performanceId`
- **본문**: 없다

`204 No Content` — 새로 찜했거나 이미 찜한 상태였다.

**멱등하다.** 상태를 토글하는 것이지 자원을 새로 만드는 것이 아니므로 `POST`가 아니라 `PUT`이고, 두 번째 호출도 성공이며 행은 늘지 않는다(`ux_wish_member`).

| 상태 | 코드 | 언제 |
|---|---|---|
| 401 | `UNAUTHENTICATED` | 토큰이 없거나 만료 |
| 404 | `PERFORMANCE_NOT_FOUND` | 그 공연이 없다 |

- **요구사항**: PERF-WISH-001

### DELETE /api/performances/{performanceId}/wish

찜을 해제한다.

- **액터**: 로그인 회원
- **본문**: 없다

`204 No Content` — 해제했거나 애초에 찜하지 않은 상태였다. 멱등하다.

| 상태 | 코드 | 언제 |
|---|---|---|
| 401 | `UNAUTHENTICATED` | 토큰이 없거나 만료 |
| 404 | `PERFORMANCE_NOT_FOUND` | 그 공연이 없다 |

**남의 찜을 지울 수 없다.** 대상은 토큰의 회원과 경로의 공연으로 정해지며 찜 식별자를 노출하지 않는다.

- **요구사항**: PERF-WISH-001

### GET /api/performances/wished-ids

내가 찜한 공연 식별자를 한 번에 돌려준다.

- **액터**: 로그인 회원
- **쿼리**: 없다

`200 OK`

```json
{ "performanceIds": [7, 8, 23] }
```

**목록 화면이 카드마다 찜 여부를 묻지 않게 하려는 것이다.** 공연 목록(`GET /api/performances`)은 공개 읽기라 응답에 회원별 값을 실을 수 없으므로(§1), 화면이 이 집합을 한 번 받아 카드에 하트를 겹쳐 그린다. 카드마다 물으면 한 화면에 스무 번 호출이 된다.

**기간이 끝난 공연도 담는다.** 찜 목록(`GET /api/performances/wishes`)과 다른 점이다 — 목록 화면은 끝난 공연의 카드도 그릴 수 있어서(검색 결과·최근 본 공연) 그 자리의 하트 상태도 맞아야 한다.

상한을 두지 않는다. 정수 배열이라 수백 개여도 가볍고, 잘라내면 잘린 뒤쪽 카드의 하트가 틀린다.

| 상태 | 코드 | 언제 |
|---|---|---|
| 401 | `UNAUTHENTICATED` | 토큰이 없거나 만료 |

- **요구사항**: PERF-WISH-001

### GET /api/performances/{performanceId}/wish

그 공연을 찜했는지 돌려준다.

- **액터**: 로그인 회원
- **본문**: 없다

`200 OK`

```json
{ "wished": true }
```

**공연 상세 응답에 넣지 않았다.** 공연 상세는 공개 읽기이고 그 응답은 토큰 유무에 따라 달라지지 않는다(§1). 회원마다 갈리는 값은 회원 전용 경로에서 준다 — 상세에 얹으면 같은 URL이 사람마다 다른 본문을 내게 되고 캐시 판단이 흐려진다.

| 상태 | 코드 | 언제 |
|---|---|---|
| 401 | `UNAUTHENTICATED` | 토큰이 없거나 만료 |
| 404 | `PERFORMANCE_NOT_FOUND` | 그 공연이 없다 |

- **요구사항**: PERF-WISH-001

### GET /api/performances/wishes

찜한 공연을 찜한 순서(최근 먼저)로 돌려준다(`PERF-WISH-002`). 커서 페이지다(`PERF-WISH-004`).

- **액터**: 로그인 회원
- **쿼리**:

| 파라미터 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cursor` | string | — | 이전 응답의 `nextCursor`. 생략하면 첫 페이지 |
| `limit` | int | 20 | 1~50 |

순서는 찜한 시각, 같으면 찜 식별자이며 둘 다 내림차순이다. 커서는 앞 페이지 마지막 행의 그 두 값이다. 응답 모양은 공통 커서 페이지다(`trade-api.md` §1.3).

`200 OK`

```json
{
  "items": [
    {
      "id": 7,
      "title": "황세현 첫번째 단독 콘서트",
      "genre": "대중음악",
      "venueName": "연남스페이스",
      "posterUrl": "https://www.kopis.or.kr/upload/pfmPoster/PF_PF300895_260914_163258.jpg",
      "startsOn": "2026-10-02",
      "endsOn": "2026-10-02",
      "availableListingCount": 4,
      "lowestNormalPrice": 36000,
      "dutchListingCount": 1,
      "lowestUnitPrice": 33000,
      "wishedAt": "2026-09-16T12:00:00Z"
    }
  ],
  "nextCursor": null,
  "hasNext": false
}
```

| 필드 | 설명 |
|---|---|
| `availableListingCount` | 지금 거래 가능한 매물 수. **0일 수 있다** — 매물이 없어져도 찜은 남는다(`PERF-WISH-003`) |
| `lowestNormalPrice` | `NORMAL` 매물의 최저 공개가. 없으면 `null`이다(`DUTCH`만 남은 경우) |
| `dutchListingCount` | 더치 매물 수 |
| `lowestUnitPrice` | 더치 현재가를 포함한 조회 시각 최저가. 카드가 적는 값이며 매물이 0건이면 `null`이다(`PERF-BROWSE-001`) |
| `nextCursor`·`hasNext` | `GET /api/performances/viewed`와 같다 |

**공연 기간이 끝난 공연은 담지 않는다**(`PERF-WISH-003`). 행을 지우는 것은 아니며, 사용자가 해제하지 않은 것을 서버가 지우지 않는다. **빼는 것은 페이지를 자르기 전이다**(`PERF-WISH-004`) — 자른 뒤에 빼면 끝난 공연이 많은 페이지가 짧아지거나 비어, `hasNext = true`인데 아무것도 없는 페이지가 생긴다.

| 상태 | 코드 | 언제 |
|---|---|---|
| 400 | `MALFORMED_REQUEST` | 스키마에 없는 쿼리 파라미터, 또는 해석할 수 없는 `cursor` |
| 401 | `UNAUTHENTICATED` | 토큰이 없거나 만료 |
| 422 | `VALIDATION_FAILED` | `limit`이 정수가 아니거나 1 미만·50 초과 |

**인기 목록과 규칙이 반대인 곳이 하나 있다.** 인기 목록은 매물 없는 공연을 빼지만(`PERF-VIEW-002`) 찜 목록은 남긴다 — 찜은 "올라오면 살 생각이 있다"는 뜻이라 매물 유무와 무관하다.

- **요구사항**: PERF-WISH-001, PERF-WISH-002, PERF-WISH-003, PERF-WISH-004, PERF-BROWSE-001

## 7. 관리자 API

### GET /api/admin/performance-sync-runs

KOPIS 야간 적재 배치의 실행 기록을 최근 순으로 조회한다. `PERF-BATCH-006`이 요구하는 "관리자가 적재 상태를 확인하는" 유일한 경로다.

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
      ],
      "abortedReason": null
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
      "failures": [],
      "abortedReason": "NullPointerException: Cannot invoke \"KopisClient$Page.kopisIds()\" because the return value is null"
    }
  ],
  "nextCursor": null,
  "hasNext": false
}
```

- `budgetExhausted`가 `true`인 실행은 실패가 아니라 정상 종료이며, 그때까지 적재된 공연은 커밋된 상태다. 미처리분은 다음 야간 실행이 이어받는다(`PERF-BATCH-003`).
- 배치가 전부 실패한 실행도 `attemptedCount > 0`, `createdCount = 0`, `updatedCount = 0`으로 남는다. 이 경우에도 사용자 조회·등록은 정상 동작한다(`PERF-BATCH-002`).
- `failures[].reason`은 **분류된 사유 코드**이며 KOPIS 응답 원문을 넣지 않는다(`PERF-BATCH-006`). 값은 `REQUIRED_FIELD_MISSING`, `MALFORMED_RESPONSE`, `KOPIS_CALL_FAILED`, `PERSIST_FAILED` 넷이다.
- **`abortedReason`은 실행 자체가 끊긴 사유다**(`PERF-BATCH-006`). 정상 종료면 `null`이다. 예전에는 이 값이 없어서 중단된 실행이 "시도 0 · 생성 0 · 실패 0"으로 남아 **아무 일도 없었던 정상 실행과 구분되지 않았다** — S15P21B105-134에서 이 때문에 원인 파악이 한 단계 늦었다.
  - 담는 것은 예외 종류와 요약 메시지뿐이다. 스택 트레이스와 KOPIS 응답 원문은 로그에만 남는다. 이 값은 관리자 화면에 실리고, 그 화면은 진단 도구가 아니라 상태 확인용이다.
  - **서비스 키는 가려서 저장한다.** 호출 예외 메시지에 요청 URL이 섞이면 키가 그대로 적히게 된다. `service=`·`apiKey=`·`token=` 같은 이름 뒤의 값은 `***`로 바꾼 뒤 기록한다.
  - `failures`(항목별 실패)와 다른 축이다. 항목 몇 건이 실패해도 실행은 계속되므로(`PERF-BATCH-005`) 그때 `abortedReason`은 `null`이다.
- 아직 진행 중인 실행은 `finishedAt`이 `null`이다.
- 이 경로는 조회 전용이다. 배치를 수동으로 트리거하는 엔드포인트는 두지 않는다. `PERF-BATCH-007`이 실행 중 재시도를 금지하고 재시도 주체를 다음 야간 실행 하나로 못박았으므로, 수동 트리거는 그 규정을 우회하는 경로가 된다.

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

### GET /api/admin/performances/{performanceId}/seat-zones

관리 화면이 한 공연의 공식 구역 목록을 편집하려고 읽는다. 응답은 공개 경로 `GET /api/performances/{performanceId}/seat-zones`와 같다(`PERF-ZONE-002`).

- **액터**: `ADMIN`
- **소유 조건**: 없다. 역할이 부족한 접근은 `403 FORBIDDEN`이다(`/api/admin/**` 보안 규칙).
- **헤더**: `Authorization: Bearer <access-token>`
- **경로 파라미터**: `performanceId`
- **쿼리·본문**: 없음

요청 예시

```
GET /api/admin/performances/403/seat-zones
Authorization: Bearer <access-token>
```

응답 `200 OK`

```json
{
  "performanceId": 403,
  "zones": ["R석", "S석", "VIP석"]
}
```

- 필드 의미는 공개 경로와 같다. 관리자에게만 더 보여 주는 필드는 없다.

- **상태·`version` 전제조건**: 없다.
- **멱등성**: 안전한 조회.
- **부수효과**: 없다.

오류

| 코드 | HTTP | 발생 조건 |
|---|---|---|
| `UNAUTHENTICATED` | 401 | 토큰 없음·무효 |
| `FORBIDDEN` | 403 | `USER` 역할의 호출 |
| `MALFORMED_REQUEST` | 400 | `performanceId`가 정수가 아님 |
| `PERFORMANCE_NOT_FOUND` | 404 | 해당 `performance` 행이 없음 |

- **요구사항**: PERF-ZONE-002

### PUT /api/admin/performances/{performanceId}/seat-zones

한 공연의 공식 구역 목록을 **통째로 교체**한다(`PERF-ZONE-001`). 빈 배열은 그 공연의 구역 관리를 해제한다.

- **액터**: `ADMIN`
- **소유 조건**: 없다. 역할이 부족한 접근은 `403 FORBIDDEN`이다(`/api/admin/**` 보안 규칙).
- **헤더**: `Authorization: Bearer <access-token>`, `Content-Type: application/json`
- **경로 파라미터**: `performanceId`
- **본문**:

| 필드 | 필수 | 규칙 |
|---|---|---|
| `zones` | Y | 문자열 배열, 100개 이하. 원소마다 앞뒤 공백을 걷어낸 값이 비어 있지 않고 30자 이하이며 쉼표가 없고 서로 겹치지 않아야 한다. 배열 순서가 표시 순서다 |

요청 예시

```
PUT /api/admin/performances/403/seat-zones
Authorization: Bearer <access-token>
Content-Type: application/json

{ "zones": [" R석 ", "S석", "VIP석"] }
```

응답 `200 OK` — 저장된 목록(공백을 걷어낸 값)

```json
{
  "performanceId": 403,
  "zones": ["R석", "S석", "VIP석"]
}
```

응답 `422 Unprocessable Content` — 규칙 위반

```json
{
  "code": "VALIDATION_FAILED",
  "message": "입력값을 확인해 주세요.",
  "fieldErrors": [
    { "field": "zones", "code": "COMMA", "message": "구역명에는 쉼표를 쓸 수 없어요." },
    { "field": "zones", "code": "DUPLICATE", "message": "같은 구역명을 중복 등록할 수 없어요." }
  ]
}
```

- **검증 순서.** 먼저 `zones`의 존재와 개수(`REQUIRED`·`TOO_MANY`)를 보고, 어기면 그 오류 하나로 끝낸다. 통과하면 원소마다 `BLANK` → `TOO_LONG` → `COMMA` → `DUPLICATE` 순으로 첫 위반 하나를 적고 다음 원소로 넘어가, 위반 원소마다 한 줄씩 모아 한 번에 돌려준다. `field`는 언제나 `zones`이며 원소 번호를 싣지 않는다.
- `DUPLICATE`는 공백을 걷어낸 값의 대소문자까지 같은 경우다.
- **하나라도 어기면 아무것도 저장하지 않는다.** 기존 목록이 그대로 남는다.
- 저장은 그 공연의 기존 행을 모두 지우고 배열 순서대로 `display_order = 0, 1, 2, …`로 다시 넣는 한 트랜잭션이다.
- **이미 등록된 매물의 `zone`과 에이전트의 `zones` 조건은 바뀌지 않는다**(`PERF-ZONE-001`).
- 관리 화면은 한 줄에 하나씩 적은 텍스트를 줄 단위로 나누고, 공백을 걷어내고, 빈 줄을 버린 배열을 보낸다.

- **상태·`version` 전제조건**: 없다. `version`을 받지 않으며 나중 요청이 이긴다.
- **멱등성**: 같은 본문을 다시 보내면 같은 목록이 된다. `Idempotency-Key`를 받지 않는다.
- **부수효과**: `performance_seat_zone`에서 그 공연의 행 삭제 후 재삽입. 알림·다른 테이블 변경 없음.

오류

| 코드 | HTTP | 발생 조건 |
|---|---|---|
| `UNAUTHENTICATED` | 401 | 토큰 없음·무효 |
| `FORBIDDEN` | 403 | `USER` 역할의 호출 |
| `MALFORMED_REQUEST` | 400 | `performanceId`가 정수가 아님, 본문 없음·JSON 아님, 스키마에 없는 필드 |
| `PERFORMANCE_NOT_FOUND` | 404 | 해당 `performance` 행이 없음. 본문 검증보다 먼저 본다 |
| `VALIDATION_FAILED` | 422 | `zones`가 배열이 아님(`INVALID_TYPE`), `zones` 누락·`null`(`REQUIRED`), 100개 초과(`TOO_MANY`), 공백뿐이거나 `null`인 원소(`BLANK`), 30자 초과(`TOO_LONG`), 쉼표 포함(`COMMA`), 중복(`DUPLICATE`) |
| `VERSION_CONFLICT` | 409 | 같은 공연을 동시에 교체하다 `uk_performance_seat_zone_name`이 충돌함. 대소문자만 다른 두 이름(`VIP석`·`vip석`)도 DB 정렬 규칙(`utf8mb4_0900_ai_ci`)상 같은 값이라 여기로 온다 |

- **요구사항**: PERF-ZONE-001

---

## 8. 회차 확보 규칙 (매물 등록 트랜잭션 내부 동작)

HTTP 경로가 없는 내부 동작이다. `POST /api/listings`(정본: `listing-api.md`)가 판매자 입력 `performanceId`와 `sessionStartsAt`을 받아 자기 트랜잭션 안에서 아래 순서를 그대로 수행한다. 다른 호출 주체는 없다.

1. **미래 검증** — `sessionStartsAt`이 요청 처리 시점(`Asia/Seoul` 현재 시각)보다 **엄격히 미래**가 아니면 `422 VALIDATION_FAILED`(`code = SESSION_STARTS_AT_NOT_FUTURE`)로 거부하고 회차도 매물도 만들지 않는다. 버퍼를 두지 않는다(`PERF-SESSION-007`).
2. **기간 검증** — `sessionStartsAt`이 `performance.starts_on` 0시부터 `performance.ends_on` 24시까지(`Asia/Seoul`) 밖이면 `422 VALIDATION_FAILED`(`code = SESSION_OUT_OF_PERIOD`)로 거부한다(`PERF-SESSION-005`).
3. **조회** — `(performance_id, starts_at)`로 기존 행을 찾는다. 있으면 그 행을 재사용하고 4로 가지 않는다(`PERF-SESSION-003`).
4. **생성** — 없으면 `INSERT`한다. 유일 제약 `ux_session_performance_starts (performance_id, starts_at)` 위반이 나면 **예외를 잡아 3을 다시 수행해 이긴 행을 재사용**하고 등록을 계속 진행한다. 판매자에게 오류를 노출하지 않으며 최종적으로 행은 정확히 하나다. 분산 락을 두지 않는다(`PERF-SESSION-004`).

부수효과: 3에서 재사용하면 `performance_session` 행 수 변화 0건, 4에서 생성하면 `+1`건이다. 회차 확보는 어떤 경우에도 행을 지우지 않는다(`PERF-SESSION-006`).

두 검증은 **신규 등록 요청에만** 걸린다. 재적재가 공연기간을 좁혀도 기존 회차와 그 회차를 지목한 매물·주문은 아무것도 바뀌지 않고, 시간이 지나 과거가 된 회차 행도 그대로 남는다(`PERF-SESSION-005`·`PERF-SESSION-007`의 비소급 규정).

에이전트 만료 상한이 참조하는 "공연 마지막 회차 시작시각"은 그 공연의 `performance_session.starts_at` 최댓값이다. 회차가 0건인 공연에서는 이 값이 존재하지 않으므로 회차 기반 상한이 계산되지 않고 `AP-REG-003`의 24시간 상한만 적용된다. 0이나 현재 시각 같은 대체값을 쓰지 않는다(`PERF-SESSION-006`). 만료 규칙 자체는 `trade-api.md`가 정본이다.

---

## 9. 요구사항 추적성

### 8.1 엔드포인트 → 요구사항

| # | 엔드포인트 | 요구사항 |
|---|---|---|
| 1 | `GET /api/performances` | PERF-BATCH-001, PERF-BATCH-002, PERF-BATCH-008, PERF-BATCH-009, PERF-BROWSE-001 |
| 2 | `GET /api/performances/genres` | PERF-BROWSE-003 |
| 3 | `GET /api/performances/{performanceId}` | PERF-BATCH-001, PERF-BATCH-002, PERF-BATCH-009, PERF-PRICE-003, PERF-SESSION-001, PERF-VERIFY-002 |
| 4 | `GET /api/performances/{performanceId}/seat-grades` | PERF-PRICE-001, PERF-PRICE-002, PERF-PRICE-003, PERF-PRICE-004, PERF-PRICE-005, PERF-PRICE-006, PERF-PRICE-007 |
| 4-1 | `GET /api/performances/{performanceId}/seat-options` | AP-REG-009 |
| 5 | `GET /api/performances/{performanceId}/sessions` | PERF-SESSION-001, PERF-SESSION-003, PERF-SESSION-005, PERF-SESSION-006, PERF-SESSION-007 |
| 6 | `GET /api/performances/{performanceId}/listings` | PERF-BROWSE-002, SRCH-FLT-002, SRCH-FLT-003, SRCH-FLT-006 |
| 7 | `POST /api/performances/{performanceId}/views` | PERF-VIEW-001, PERF-VIEW-003, PERF-VIEW-008 |
| 8 | `GET /api/performances/popular` | PERF-VIEW-002, PERF-VIEW-005, PERF-BROWSE-001 |
| 9 | `GET /api/performances/viewed` | PERF-VIEW-003, PERF-VIEW-004, PERF-VIEW-007, PERF-VIEW-008, PERF-BROWSE-001 |
| 9-1 | `DELETE /api/performances/viewed/{performanceId}` | PERF-VIEW-008 |
| 9-2 | `DELETE /api/performances/viewed` | PERF-VIEW-008 |
| 10 | `PUT /api/performances/{performanceId}/wish` | PERF-WISH-001 |
| 11 | `DELETE /api/performances/{performanceId}/wish` | PERF-WISH-001 |
| 12 | `GET /api/performances/wished-ids` | PERF-WISH-001 |
| 13 | `GET /api/performances/{performanceId}/wish` | PERF-WISH-001 |
| 14 | `GET /api/performances/wishes` | PERF-WISH-001, PERF-WISH-002, PERF-WISH-003, PERF-WISH-004, PERF-BROWSE-001 |
| 15 | `GET /api/admin/performance-sync-runs` | PERF-BATCH-002, PERF-BATCH-003, PERF-BATCH-005, PERF-BATCH-006, PERF-BATCH-007 |
| 16 | `GET /api/performances/lastcall` | PERF-LAST-001, PERF-LAST-002, PERF-LAST-003, PERF-LAST-004, PERF-LAST-005, PERF-LAST-006, PERF-BROWSE-001 |
| 17 | `GET /api/performances/lastcall/calendar` | PERF-LAST-003, PERF-LAST-007 |
| 18 | `GET /api/performances/{performanceId}/seat-zones` | PERF-ZONE-002, PERF-ZONE-003 |
| 19 | `GET /api/admin/performances/{performanceId}/seat-zones` | PERF-ZONE-002 |
| 20 | `PUT /api/admin/performances/{performanceId}/seat-zones` | PERF-ZONE-001 |
| 21 | `GET /api/poster-images` | PERF-POSTER-001, PERF-POSTER-002, PERF-POSTER-003 |

### 8.2 내부 트리거(엔드포인트 없음)

| 내부 트리거 | 실행 시점 | 하는 일 | 요구사항 |
|---|---|---|---|
| KOPIS 야간 적재 배치 | 앱 서버 `@Scheduled`, `Asia/Seoul` 매일 04:00. 별도 배치 서버 없음 | 공연 단위 트랜잭션으로 `kopis_id` 기준 upsert. 적재 필드는 공연명·기간·장르·포스터 URL·공연장명·`seatscale`과 `pcseguidance` 파싱 결과뿐이다. 일일 호출 한도 소진 시 정상 종료하고 나머지는 다음 실행이 이어받는다. 실패 항목은 그 공연만 롤백하고 다음 공연으로 계속하며, 실행 중 재시도 루프를 만들지 않는다. KOPIS가 반환을 멈춘 공연도 삭제·숨김하지 않는다. 이미 카탈로그에 있는 공연은 발견 패스가 상세를 다시 읽지 않고 신규 식별자만 상세 호출을 쓴다. 별도 갱신 패스가 종료되지 않았고 설정된 지평 안에서 시작하는 공연 중 `last_synced_at`이 오래된 것부터 설정된 건수만큼만 다시 읽는다. 실행마다 `performance_sync_run` 1행을 남긴다 | PERF-BATCH-001, PERF-BATCH-002, PERF-BATCH-003, PERF-BATCH-004, PERF-BATCH-005, PERF-BATCH-006, PERF-BATCH-007, PERF-BATCH-008, PERF-BATCH-009, PERF-BATCH-010, PERF-BATCH-011 |
| `pcseguidance` 등급·정가 파싱 | 위 배치의 공연별 트랜잭션 안 | 모든 조각이 (등급명, 음이 아닌 정수 KRW) 쌍으로 해석되고 쌍이 1개 이상일 때만 성공. 미해석 조각이 하나라도 남거나 같은 등급명이 다른 금액으로 두 번 나오면 실패. 천 단위 구분자와 `원`을 제거한 뒤 정수 변환하고, 정수가 아니면 미해석으로 본다. 성공이면 `seat_grade_parsed = true`와 등급 맵을, 실패면 `false`와 `{}`를 같은 트랜잭션에서 함께 쓴다. 재적재로 결과가 뒤집히면 두 값도 함께 뒤집는다. 기존 `listing.face_value`는 건드리지 않는다 | PERF-PRICE-001, PERF-PRICE-002, PERF-PRICE-003, PERF-PRICE-007 |
| 회차 확보 | `POST /api/listings` 트랜잭션 안(§7) | 미래 검증 → 기간 검증 → 조회 → 없으면 INSERT, 유일 제약 위반이면 재조회 후 재사용 | PERF-SESSION-002, PERF-SESSION-003, PERF-SESSION-004, PERF-SESSION-005, PERF-SESSION-006, PERF-SESSION-007 |
| KOPIS 응답 필드명 확인 | 구현 착수 전 1회, 수동 | 발급된 키로 `curl "http://kopis.or.kr/openApi/restful/pblprfr/PF251017?service=YOUR_KEY"`를 호출해 `pcseguidance`·`dtguidance`·`seatscale` 필드명을 확인한다. 이름이 다르면 필드 매핑만 고치고 적재 경계와 이 문서의 5개 엔드포인트는 바꾸지 않는다. 등급·정가 필드가 아예 없으면 전 공연을 파싱 실패로 적재해 판매자 직접 입력 경로를 쓴다. 확인 결과와 일일 호출 한도 값을 함께 확정한다 | PERF-VERIFY-001 |
| 포스터 사전 생성 | 앱 서버 `@Scheduled`, 기동 5초 뒤(`getit.poster.prewarm-initial-delay`)와 이후 6시간마다(`getit.poster.prewarm-interval`). 작업은 가상 스레드로 넘기고 스케줄러는 즉시 돌아온다. 앞선 실행이 끝나지 않았으면 건너뛴다 | 구매 가능 매물이 있는 오늘 이후 회차를 시작시각 순으로 최대 32건 읽어 서로 다른 `poster_url` 10개를 모으고, 각각 JPEG 320·480·640px 변형을 `GET /api/poster-images`와 같은 캐시에 만든다(화면이 요청하는 형식·폭과 같아야 쓰인다). 한 장의 실패는 로그만 남기고 다음으로 넘어간다 | PERF-POSTER-002, PERF-POSTER-004 |

**배치가 하지 않는 일**: `dtguidance`를 파싱·저장하지 않고 회차를 한 건도 만들지 않는다(`PERF-SESSION-001`). 포스터 원본을 `performance`에 적재하지 않고 URL 문자열만 저장한다(`PERF-BATCH-009`). 화면용 `/api/poster-images`는 원본과 폭별 축소본을 디스크에 캐시하며, 별도 사전 생성 작업이 구매 가능한 임박 공연 10개의 JPEG 320·480·640px을 서버 기동 뒤와 6시간마다 준비한다. 이 작업은 거래 스케줄러를 막지 않는 가상 스레드에서 실행된다. 회차를 삭제하지 않는다(`PERF-SESSION-006`). 카탈로그 JSON 요청 처리 중에 KOPIS API를 호출하는 경로는 없다(`PERF-BATCH-001`).

### 8.3 요구사항 → 소비처

| 요구사항 | 소비처 |
|---|---|
| PERF-BATCH-001 | 엔드포인트 1·2, KOPIS 야간 적재 배치 |
| PERF-BATCH-002 | 엔드포인트 1·2·6, KOPIS 야간 적재 배치 |
| PERF-BATCH-003 | 엔드포인트 6, KOPIS 야간 적재 배치 |
| PERF-BATCH-004 | KOPIS 야간 적재 배치 |
| PERF-BATCH-005 | 엔드포인트 6, KOPIS 야간 적재 배치 |
| PERF-BATCH-006 | 엔드포인트 6, KOPIS 야간 적재 배치, §1.3 `performance_sync_run` |
| PERF-BATCH-007 | 엔드포인트 6, KOPIS 야간 적재 배치 |
| PERF-BATCH-008 | 엔드포인트 1, KOPIS 야간 적재 배치 |
| PERF-BATCH-009 | 엔드포인트 1·2, KOPIS 야간 적재 배치 |
| PERF-BATCH-010 | KOPIS 야간 적재 배치 |
| PERF-BATCH-011 | KOPIS 야간 적재 배치 |
| PERF-PRICE-001 | 엔드포인트 3, `pcseguidance` 파싱 |
| PERF-PRICE-002 | 엔드포인트 3, `pcseguidance` 파싱 |
| PERF-PRICE-003 | 엔드포인트 2·3, `pcseguidance` 파싱, §1.3 `seat_grade_parsed` |
| PERF-PRICE-004 | 엔드포인트 3, `POST /api/listings`(`listing-api.md`) |
| PERF-PRICE-005 | 엔드포인트 3, `POST /api/listings`(`listing-api.md`) |
| PERF-PRICE-006 | 엔드포인트 3(사전 검증 엔드포인트 부재) |
| PERF-PRICE-007 | 엔드포인트 3, `pcseguidance` 파싱 |
| PERF-SESSION-001 | 엔드포인트 2·4, KOPIS 야간 적재 배치 |
| PERF-SESSION-002 | 회차 확보(§7) |
| PERF-SESSION-003 | 엔드포인트 4, 회차 확보(§7) |
| PERF-SESSION-004 | 회차 확보(§7) 4단계 |
| PERF-SESSION-005 | 엔드포인트 4, 회차 확보(§7) 2단계 |
| PERF-SESSION-006 | 엔드포인트 4, 회차 확보(§7) |
| PERF-SESSION-007 | 엔드포인트 4(`upcomingOnly`), 회차 확보(§7) 1단계 |
| PERF-BROWSE-001 | 엔드포인트 1(`hasAvailableListings`와 집계 세 필드) |
| PERF-BROWSE-002 | 엔드포인트 5 |
| PERF-VERIFY-001 | KOPIS 응답 필드명 확인(구현 착수 전) |
| PERF-VERIFY-002 | 엔드포인트 2(`seatScale` 참고값 노출 한정) |
| PERF-ZONE-001 | 엔드포인트 20 |
| PERF-ZONE-002 | 엔드포인트 18·19 |
| PERF-ZONE-003 | 엔드포인트 18, `POST /api/listings`(`listing-api.md`, 서버 검증은 `LIST-REG-004`) |
| PERF-POSTER-001 | 엔드포인트 21 |
| PERF-POSTER-002 | 엔드포인트 21, 포스터 사전 생성 |
| PERF-POSTER-003 | 엔드포인트 21 |
| PERF-POSTER-004 | 포스터 사전 생성 |

## 10. 추가 결정

요구사항 문서에 직접 대응 문장이 없어 이 문서에서 확정한 항목이다.

1. **`GET /api/admin/performance-sync-runs`를 둔 근거**: `PERF-BATCH-006`이 실행 기록의 보존과 "관리자는 이 기록으로 적재 상태를 확인한다"를 함께 규정한다. 확인 경로가 DB 직접 조회뿐이면 그 규정이 구현으로 내려가지 않으므로 조회 전용 엔드포인트 하나만 둔다. 배치 수동 실행·재시도 트리거는 `PERF-BATCH-007`이 금지하므로 만들지 않는다.
2. **좌석등급 조회를 상세와 별도 경로로 둔 근거**: 매물 등록 폼은 정가 자동 입력 여부(`PERF-PRICE-004`/`PERF-PRICE-005` 분기) 하나만 필요하고 포스터·기간은 필요 없다. 상세 응답에도 같은 값이 들어 있으므로 두 경로 중 어느 쪽을 써도 값은 동일하며, 불일치가 생길 수 있는 별도 저장소를 만들지 않는다.
3. **공연 목록의 기간 필터 의미**: `startsFrom`·`startsTo`를 시작일 범위가 아니라 **공연 기간과의 겹침**으로 해석한다(`ends_on >= startsFrom`, `starts_on <= startsTo`). 이미 시작해 아직 진행 중인 공연이 "다음 달 볼 공연" 탐색에서 빠지는 것이 사용자 기대에 어긋나기 때문이다.
4. **공연별 매물 목록을 `GET /api/search/listings`의 파라미터가 아니라 별도 경로로 둔 근거**: `SRCH-FLT-001`이 검색 필터 집합을 닫힌 집합으로 못박고 공연을 명시적으로 배제하면서, 같은 조문에서 "공연 상세 화면에서 그 공연의 매물 목록으로 들어가는" 경로를 인정한다. 즉 공연은 필터가 아니라 진입점이며, 진입점은 쿼리 파라미터가 아니라 경로로 표현하는 것이 REST 관례와도 맞는다. 검색에 `performanceId`를 더하면 닫힌 집합이 깨지고, 그 파라미터를 받는 순간 "그럼 `sessionId`도" 하는 식으로 필터 열이 늘어난다.
5. **항목 스키마를 `search-api.md`에서 인용만 하고 복제하지 않는 근거**: 두 경로가 같은 매물 카드를 그린다. 스키마를 양쪽에 적으면 필드가 하나 늘 때 한쪽만 고쳐져 프론트가 카드 컴포넌트를 두 벌 갖게 된다. 루트 `CLAUDE.md`의 "같은 규칙이 두 곳에 있으면 반드시 갈라진다"를 그대로 적용한 것이다.
6. **`upcomingOnly` 기본값을 `false`로 둔 근거**: `PERF-SESSION-006`이 회차를 지우지 않으므로 과거 회차 행이 계속 쌓인다. 다만 지난 회차를 참조하는 기존 주문·분쟁 화면이 회차 정보를 읽어야 하므로 기본 응답에서 감추지 않고, 등록·검색 화면이 `true`를 붙여 거른다.
5. **`failures[].reason` 어휘**: `PERF-BATCH-006`이 "분류된 사유"만 요구하고 목록을 주지 않아 `REQUIRED_FIELD_MISSING`, `MALFORMED_RESPONSE`, `KOPIS_CALL_FAILED`, `PERSIST_FAILED` 넷으로 확정했다. `PERF-BATCH-005`가 실패로 규정한 세 경우(응답 필드 누락, 형식 오류, 개별 호출 실패)에 저장 단계 실패를 더한 집합이다.
