# 라스트콜 전용 엔드포인트 — 설계

- 작성일: 2026-09-22
- 상태: 승인 대기
- 관련 이슈: S15P21B105-210

## 1. 배경

라스트콜(화면 문구 `임박 공연`)은 전용 API가 없다. 매물 검색을 빌려 쓴다.

```
LastcallPage.tsx:194      useListingSearch({ dateFrom: range.from, dateTo: range.to, limit: 100 })
ApiLastcallHero.tsx:25    useListingSearch({ dateFrom: today, limit: 100 })
```

두 호출 모두 `limit=100`으로 한 번만 부르고 `nextCursor`를 따라가지 않는다. 그리고 그 검색의
정렬은 가격 오름차순뿐이다 — `sort`는 `PRICE_ASC`만 허용하고 생략 시 기본값도 같다
(`docs/api/search-api.md` §3 파라미터표, `SearchQuery.java:46`).

**그래서 라스트콜은 "공연이 임박한 100건"이 아니라 "제일 싼 100건"을 가져온다.** 이름이
임박 공연인데 정렬 축이 가격이다.

### 1.1 실측 피해 (개발 환경, 2026-09-22)

| 보는 달 | 그 달 총 매물 | 화면에 오는 것 | 잘리는 것 | 100번째 가격 |
|---|---|---|---|---|
| 9월 | 287 | 100 | 187 | 60,000원 |
| 10월 | 1,303 | 100 | 1,203 | 39,000원 |
| 11월 | 434 | 100 | 334 | — |

6만원을 넘는 9월 매물은 전부 사라진다. `현대카드 슈퍼콘서트 28, 위켄드 (The Weeknd)`
(listingId 2819, performanceId 3228, 2026-10-07 14:00, 97,000원, `AVAILABLE`)는 10월
가격순 899번째라 어느 달을 골라도 나오지 않는다. 검색(`keyword=위켄드`)에서는 즉시 나온다.

홈 배너는 더 심하다. **오늘 공연 자체를 놓친다.**

| | 최조 5개 |
|---|---|
| 지금 (싼 100건 안에서 회차순 정렬) | 9/23 14:30 썸데이 · 9/23 19:00 LIVE in SETi · 9/26 … |
| 잘리지 않았다면 | **9/22 14:00** 남양주 시립합창단 · 9/22 14:00 엠. 버터플라이 · … |

오늘 공연 매물이 40,000~42,000원인데 싼 100건의 컷이 37,000원이라, 임박 공연 배너에
오늘 공연이 한 건도 없다.

### 1.2 왜 검색 API를 고치지 않는가

프론트에서 `sort`로 해결할 방법이 없다. 스펙과 구현 모두 `PRICE_ASC` 하나만 허용하고
다른 값은 `400 MALFORMED_REQUEST`다. 커서를 끝까지 따라가는 것도 답이 아니다 — 10월이
14페이지, 전체 2,272건이다.

`SRCH-FLT-002`("정렬은 낮은가격순 하나뿐")는 검색 화면의 결정이고 유효하다. 라스트콜은
검색과 단위가 다르다 — 검색은 매물을 고르는 화면이고, 라스트콜은 공연(회차)을 훑는
화면이다(`frontend/CLAUDE.md`). 남의 계약에 정렬 축을 하나 더 얹는 대신 자기 계약을 갖는다.

## 2. 범위

**하는 것**

- `GET /api/performances/lastcall` 신설 — 공연×회차 목록, 회차시각 오름차순, 커서 페이지
- `GET /api/performances/lastcall/calendar` 신설 — 달력 칸 밀도
- `PERF-LAST-001~007` 요구사항 신설. 라스트콜은 지금 `docs/requirements/`에 요구사항이
  **아예 없다**(`grep '라스트콜\|임박' docs/requirements/` → 0건). 시안만 보고 만들어진
  화면이라 이번에 규범을 세운다
- `LastcallPage`·`ApiLastcallHero`를 새 API로 교체
- 라스트콜 카드를 회차 카드 한 모양으로 통일

**하지 않는 것**

- `GET /api/search/listings` 변경 — 정렬 선택지를 늘리지 않는다
- `GET /api/performances/popular` 변경 — 인기 순위는 이 결함과 무관하다
- `GET /api/home/recent-listings` 변경
- ERD 변경 — 새 컬럼·테이블이 없다
- 시퀀스 다이어그램 추가 — 읽기 전용이라 트랜잭션 경계가 새로 생기지 않는다
- 화면 구조 변경 — 월 달력 + 날짜별 목록을 유지한다(2026-09-22 결정)

## 3. 계측이 응답 모양을 정했다

같은 공연·같은 회차 매물을 한 장으로 접는 것이 이 화면의 규칙인데
(`frontend/CLAUDE.md`), **접기 효과가 거의 없다.**

| 달 | 매물 | 공연×회차(접은 뒤) | 공연 | 하루 최대 |
|---|---|---|---|---|
| 9월 | 287 | 285 | 220 | 76 |
| 10월 | 1,303 | 1,303 | 1,283 | 124 |
| 11월 | 434 | 434 | 433 | 65 |

10월은 매물 하나당 회차 하나다. 그래서 **월 전체를 한 응답에 담는 선택지는 없다.** 달력
밀도와 날짜별 목록을 갈라 받는다.

하루 최대 124건도 한 번에 주지 않는다. 커서 페이지로 나눈다.

## 4. API ① `GET /api/performances/lastcall`

공연일이 가까운 회차를 이른 것부터 돌려준다. 공개 읽기(인증 불필요).

| 파라미터 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `from` | `YYYY-MM-DD` | Y | — | `Asia/Seoul` 기준 날짜. 이 날짜 이상의 회차 |
| `to` | `YYYY-MM-DD` | N | 없음 | 상한. 생략하면 상한 없음. `from <= to` |
| `cursor` | string | N | 없음 | |
| `limit` | int | N | 20 | 1~100 |

행은 **공연×회차** 하나씩이다. 정렬은 `performance_session.starts_at` 오름차순이고
타이브레이크는 `session_id`다 — `performance_session.id`가 테이블 PK라 전역 유일하므로
`(starts_at, id)`만으로 전순서가 된다. `performance_id`를 더하지 않는다.
**구매 가능 매물이 0건인 회차는 뺀다** — 살 수 없는 카드를 임박 공연에 올릴 이유가 없다.

이 정렬·커서 키는 기존 `GET /api/performances/{id}/sessions`와 같다
(`PerformanceSessionRepository.findSessions`: `ORDER BY s.startsAt ASC, s.id ASC`).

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
      "lowestNormalPrice": 97000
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
| `dutchListingCount` | 그 회차의 자동인하 매물 수. 카드 배지 |
| `lowestNormalPrice` | 그 회차 `NORMAL` 매물의 최저 공개가. `NORMAL`이 없으면 `null`(`PERF-BROWSE-001`과 같은 규칙). 0이나 정가로 대체하지 않는다 |

### 4.1 싣지 않는 것

**`lowestUnitPrice`를 넣지 않는다.** 더치 현재가는 조회 시각의 함수라(`SRCH-FLT-003`)
목록에 실으면 새로고침마다 값이 바뀐다. `GET /api/performances/popular`은 하위 호환으로
이 필드를 들고 있지만 화면에 쓰지 말라고 적혀 있다 — 새 API가 그 빚을 물려받을 이유가 없다.

**D-day 문자열을 넣지 않는다.** `ApiLastcallHero`의 `ddayLabel`이 이미 KST 달력 날짜
차이로 계산하고, 그 규칙(23:30 공연과 00:30 공연은 "몇 시간 뒤"로는 비슷하지만 오늘과
내일로 갈린다)은 표시 규칙이라 클라이언트에 있어야 맞다.

**좌석·수량·`listingId`를 넣지 않는다.** 회차 카드 한 모양으로 통일했으므로(§8) 매물
필드가 필요 없다. 매물을 고르는 일은 공연 상세(`/performances/:id`)가 맡는다.

### 4.2 오류

`docs/requirements/escrow-order-requirements.md` §1.2를 따른다.

| 코드 | HTTP | 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | 스키마에 없는 쿼리 파라미터, 해석할 수 없는 `cursor` |
| `VALIDATION_FAILED` | 422 | `from` 누락, 잘못된 날짜 형식, `from > to`, `limit`이 1~100 밖이거나 비정수 |

페이지네이션 규약은 `docs/api/trade-api.md` §1.3을 그대로 쓴다 — 기본 20, 최대 100,
`limit` 위반은 422, 해석 불가 `cursor`는 400이다. 이 문서가 규약을 다시 정의하지 않는다.

## 5. API ② `GET /api/performances/lastcall/calendar`

달력 칸에 적을 밀도만 돌려준다. 공개 읽기.

| 파라미터 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `from` | `YYYY-MM-DD` | Y | `Asia/Seoul` 기준 |
| `to` | `YYYY-MM-DD` | Y | `from <= to`. 최대 92일 |

`month=2026-10`이 아니라 `from`·`to`를 쓴다. §4와 파라미터 이름·의미를 하나로 유지하면
클라이언트가 규칙을 한 번만 배운다. 달력이 앞뒤 달 일부를 함께 그리게 되어도 계약이
바뀌지 않는다.

`200 OK`

```json
{ "days": [{ "date": "2026-10-07", "performanceCount": 12 }] }
```

| 필드 | 설명 |
|---|---|
| `performanceCount` | 그 날짜의 **distinct (공연, 회차)** 수. §4가 그 날짜에 돌려줄 행 수와 같다 |

`performanceCount`가 매물 수가 아니라 회차 수인 이유는 화면 결정이 이미 그렇기 때문이다
(`frontend/CLAUDE.md`, 2026-09-21): "이 화면의 숫자는 전부 공연(회차) 수이고 단위는 `개`다.
달력 칸·날짜 제목·구간 머리글이 모두 눈에 보이는 카드 수와 같다." 예전에 매물 수를 세서
제목이 `3건`인데 카드는 두 장이던 결함을 되풀이하지 않는다.

**0건인 날짜는 배열에서 생략한다.** 달력은 0을 그리지 않으므로 빈 날짜를 실어 보내면
클라이언트가 걸러내는 일만 늘어난다.

**상한 92일**은 달력 한 화면이 최대 3개월이라는 뜻이다. 상한이 없으면 1년치 요청
하나로 전 기간을 집계하는 쿼리가 열린다. 92일을 넘으면 `422 VALIDATION_FAILED`다.

오류는 §4.2와 같다. 다만 `to`가 필수이므로 누락도 `422 VALIDATION_FAILED`이고,
`cursor`·`limit`은 받지 않으므로 보내면 `400 MALFORMED_REQUEST`다 — 집계 응답은
페이지를 나누지 않는다(최대 92행).

## 6. 집계 술어는 한 곳에 둔다 — 가장 위험한 지점

`SearchService#rollupByPerformance`는 **공연 단위** 집계다(`PERF-BROWSE-001`). 인기 목록과
내 선반이 이걸 공유해서 숫자가 갈라지지 않는다.

라스트콜은 **회차 단위** 집계가 필요해서 쿼리를 새로 써야 한다. 여기서 "구매 가능 매물"
술어를 따로 쓰면 검색 건수와 라스트콜 건수가 갈린다. 이 리포가 반복해서 겪은 실패 방식이고,
`PERF-BROWSE-003`에도 같은 경고가 적혀 있다("다른 술어를 쓰면 탭에 적힌 건수와 목록의
길이가 어긋난다").

대응은 둘이다.

1. 구매 가능 판정 술어를 `com.getit.listing.ListingSql.AVAILABLE` 한 곳에 두고
   `SearchRepository`와 새 `LastcallRepository`가 **같은 상수를 참조한다.** 술어를
   복사하지 않는다
2. 두 집계가 같은 답을 내는지 검증하는 테스트를 둔다 — 한 공연의 회차별 `listingCount`
   합이 그 공연의 `listingCount`와 같아야 한다

## 7. 백엔드 구조

```
listing/ListingSql          신규   구매 가능 판정 SQL 술어 한 곳
performance/LastcallRepository 신규 회차 조회·회차별 집계·일자별 집계 (JdbcClient)
performance/PerformanceLastcallService 신규 조립·검증
performance/dto/LastcallResponse 신규 두 응답 레코드
PerformanceController              매핑 2개 추가
SearchRepository                   AVAILABLE 상수를 ListingSql로 옮기고 참조
```

`ListingSql`을 꺼내는 이유가 §6이다. 구매 가능 술어는 지금 `SearchRepository`의
package-private 상수라 `com.getit.performance`에서 쓸 수 없고, 복사하면 §6이 경고한
갈라짐이 그대로 일어난다. 상수를 한 곳으로 올리고 양쪽이 참조한다.

`SearchRepository`에 회차 쿼리를 더하지 않는다 — 이미 큰 파일이고, "검색"이 라스트콜
쿼리를 소유하는 것은 경계가 맞지 않는다. 공유하는 것은 술어 한 줄이면 충분하다.

`PerformanceShelfService`에 얹지 않는다. 그건 "내 선반"(최근 본 공연·찜)이라 회원 축이고
라스트콜은 공개·회차 축이다. 이미 파일이 커서 한 파일이 두 가지를 하게 된다.

**커서 코덱을 새로 만들지 않는다.** `PerformanceCursorCodec`에 이미
`SessionCursor(Instant startsAt, long id)`와 `encode`·`decodeSession`이 있고, §4가 쓰는
정렬 키와 정확히 같다. 새 코덱을 만들면 같은 키를 두 번 인코딩하는 코드가 생긴다.

이 재사용의 대가는 두 엔드포인트의 커서가 서로 해독된다는 것이다(페이로드 `type`이 둘 다
`"session"`). 커서는 불투명 문자열이고 클라이언트가 교차 전달할 경로가 없으며, 두 곳의
정렬 키가 같아서 해독돼도 결과가 이상해지지 않는다. 기존 코드가 이미 받아들인 결합이다.

## 8. 프론트 구조

### 8.1 새로 만드는 것

- `src/api/lastcall.ts` — `loadLastcall(params, signal)`, `loadLastcallCalendar(params, signal)`
- `src/features/market/LastcallSessionCard.tsx` — 회차 카드

### 8.2 카드는 한 모양이다

지금은 매물이 1건이면 매물 상세로 가는 매물 카드, 여러 건이면 `최저가 부터`·`매물 N건`을
보여주고 공연 상세로 가는 접힌 카드다. **한 화면에 카드 두 모양이 섞여 있다.** 시안이
"구간 카드는 몇 장이든 한 디자인"이라고 정한 것과 같은 결의 문제다.

회차 카드 하나로 통일하고 항상 공연 상세로 보낸다. 매물이 1건인 경우 클릭이 한 번
늘어나는 것이 값이고, 카드가 한 모양인 것이 그 값을 받는다.

**티켓 모양은 유지한다.** `TicketTear`와 기존 타이포 4층을 그대로 쓴다 — 라스트콜이
티켓 카드 화면이라는 것은 이 변경과 무관하다. `ApiListingCard`를 재사용할 수 없는 이유는
그것이 좌석·수량·`listingId`를 요구하고 §4.1에서 응답에 싣지 않기로 했기 때문이다.

### 8.3 교체

| 파일 | 지금 | 바뀌는 것 |
|---|---|---|
| `LastcallPage.tsx` | `useListingSearch({dateFrom, dateTo, limit:100})` | 달력은 `loadLastcallCalendar({from,to})`, 고른 날짜는 `loadLastcall({from:그날, to:그날})` + 커서 더보기 |
| `ApiLastcallHero.tsx` | `useListingSearch({dateFrom:today, limit:100})` + 클라이언트 그룹핑 | `loadLastcall({from:today, limit:16})` → 공연 기준 10개. 그룹핑 코드 삭제 |

배너가 `limit:16`인 이유는 서버 행이 공연×회차라 같은 공연의 다른 회차가 연달아 올 수 있고,
공연 기준 10장을 채우려면 여유가 필요하기 때문이다. 16은 측정값에 근거한다 — 공연 대비
공연×회차 비율이 9월 285/220(1.30), 10월 1,303/1,283(1.02)이라 최악에서도 13행이면 10공연을
덮는다. 남는 세 행은 이미 시작해 화면에서 빼는 회차 몫이다(아래). 처음 설계는 5장·`limit:8`
이었고 2026-09-23에 10장으로 늘렸다.

**시작한 회차는 배너가 먼저 뺀다.** 조회 하한이 `from`의 KST 0시라 서버는 오늘 이미 시작한
회차도 돌려줄 수 있다 — 그 회차가 목록에서 빠지는 것은 1분 틱이 매물을 내린 뒤다
(`LIST-STATE-008` → `PERF-LAST-002`). 배너는 `sessionStartsAt <= now`인 행을 그룹핑 전에
버리므로 같은 공연의 다음 회차가 그 공연의 카드가 된다. 화면을 연 채 가장 이른 회차가
시작하면 그 카드는 즉시 빠지고, **시작 90초 뒤에 한 번 다시 조회해** 빈자리를 채운다. 틱보다
먼저 부르면 같은 회차가 또 오기 때문이다. 이 재조회는 장수를 채우려는 2차 요청이 아니며,
실패해도 그려 둔 배너를 오류로 덮지 않는다.

### 8.4 목업 모드

지금처럼 `USE_REAL_API`로 갈라 기존 목업 경로(`lastcallExtraTickets` + `mockListingItem`)를
남긴다. 목업에는 회차 축이 없어 새 응답 형태를 지어낼 근거가 없고, 목업 경로를 지우는 것은
이 변경의 범위가 아니다.

## 9. 규범 문서

### 9.1 요구사항 신설 — `PERF-LAST-001~007`

`docs/requirements/performance-catalog-requirements.md`에 매니페스트 행(§3)·상세 절·인수
조건 행(§9)을 각각 한 벌씩 넣는다. **매니페스트 ID 하나당 인수조건 행 하나**다.

| ID | 내용 |
|---|---|
| `PERF-LAST-001` | 임박 공연 목록의 단위는 공연×회차이고 정렬은 회차 시작시각 오름차순이다. 가격으로 정렬하지 않는다 |
| `PERF-LAST-002` | 구매 가능 매물이 0건인 회차는 목록에서 뺀다 |
| `PERF-LAST-003` | 날짜 경계는 `Asia/Seoul` 기준이다. `from`은 필수, `to`는 생략 가능하며 생략하면 상한이 없다 |
| `PERF-LAST-004` | 커서 페이지로 돌려주며 `limit` 기본값은 20, 허용 범위는 1~100이다 |
| `PERF-LAST-005` | 회차별 매물 수·최저가·더치 수는 `PERF-BROWSE-001`과 같은 술어로 센다. 한 공연 회차들의 매물 수 합은 그 공연의 매물 수와 같다 |
| `PERF-LAST-006` | 목록은 더치 현재가를 싣지 않는다(`SRCH-FLT-003`) |
| `PERF-LAST-007` | 달력 밀도는 일자별 distinct 회차 수이며, 그 값은 같은 날짜로 목록을 조회했을 때의 총 행 수와 같다. 0건인 날짜는 생략한다 |

`PERF-LAST-001`은 이 결함의 재발 방지 조항이다. "가격으로 정렬하지 않는다"를 규범에
적어 두지 않으면 다음 사람이 다시 검색 API를 빌려 쓴다.

### 9.2 API 명세

`docs/api/performance-catalog-api.md`에 엔드포인트 2개를 추가한다. `GET
/api/performances/popular` 바로 뒤가 자리다 — 둘 다 공연 단위 공개 선반 조회다.

### 9.3 프론트 지침

`frontend/CLAUDE.md`의 "임박 공연 달력은 밀도만 말한다" 절에 두 줄을 고친다.

- 데이터 출처가 매물 검색이 아니라 전용 엔드포인트임을 적는다
- "접힌 카드는 `최저가 부터`와 `매물 N건`을 보여주고 공연 상세로 보낸다"를 "회차 카드는
  한 모양이고 항상 공연 상세로 보낸다"로 고친다

### 9.4 검증

```bash
python3 backend/tools/api-diff.py     # "명세 없음" 0 유지
```

루트 `CLAUDE.md`의 문서 검증 네 개를 모두 돌린다. 매니페스트 ID와 인수조건 행 수가
맞아야 하고 엔드포인트 경로 중복이 없어야 한다.

## 10. 검증과 테스트

### 10.1 백엔드

| 대상 | 확인 |
|---|---|
| 정렬 | 회차시각 오름차순. 같은 시각이면 `(performanceId, sessionId)` |
| 커서 | 페이지 경계에서 항목이 빠지거나 겹치지 않는다. 같은 시각 회차가 경계에 걸린 경우 포함 |
| `to` 생략 | 상한 없이 미래 전체 |
| 빈 회차 제외 | 매물 0건, `AVAILABLE`이 아닌 매물만 있는 회차가 빠진다 |
| `limit` | 0·101·`"a"`가 각각 422 |
| `from > to` | 422 |
| 달력·목록 정합 | `calendar`의 `performanceCount`가 같은 날짜 목록의 총 행 수와 같다 |
| 집계 술어 공유 | 한 공연 회차별 `listingCount` 합 == 그 공연의 `listingCount`(§6) |
| 더치 필드 | 응답에 `lowestUnitPrice`가 없다 |

### 10.2 회귀 기준을 실데이터로 박는다

개발 환경 데이터 기준으로 다음이 성립해야 한다. 이 결함이 재발하면 여기서 걸린다.

- `from=2026-10-01&to=2026-10-31`을 커서 끝까지 따라가면 **위켄드(performanceId 3228,
  sessionId 2026-10-07 14:00 회차)가 반드시 나온다**
- `from=<오늘>`의 첫 페이지 첫 행의 `sessionStartsAt`이 **오늘 또는 그 이후 가장 이른
  회차**다. 오늘 회차가 있으면 오늘이 나온다

### 10.3 프론트

- 배너가 오늘 회차를 포함한다
- 달력 칸 숫자와 그 날짜를 눌렀을 때 카드 수가 같다
- 하루 100건이 넘는 날짜에서 더보기가 나오고 눌러서 다음 페이지가 붙는다
- 목업 모드에서 새 API를 부르지 않는다

## 11. 위험

**회차 단위 집계 쿼리의 비용.** 하루 124행 × 회차별 매물 집계다. `listing`에
`(session_id, status)` 인덱스가 없으면 느려질 수 있다. 구현 중 실행계획을 확인하고
필요하면 인덱스를 추가한다 — 추가하면 ERD의 인덱스 절도 같이 고친다(그때는 ERD 변경이
범위에 들어온다).

**배너의 `limit:16` 가정.** 앞선 공연들이 회차를 여럿 겹쳐 16행 안에 공연이 10개가 안 되면
배너가 10장을 못 채운다. 측정 비율(1.02~1.30)로는 일어나지 않지만, 채우지 못하면 적게
그린다 — 빈 카드를 만들거나 장수를 채우려고 2차 요청을 보내지 않는다. 배너는 10장이
목표지 계약이 아니다.

**달력 상한 92일.** 클라이언트가 월 달력 한 칸씩 이동하는 지금 구조에서는 넉넉하다.
나중에 연간 보기가 생기면 이 상한이 먼저 걸린다.

## 12. 미결 사항

없다. 화면 구조(월 달력 유지), 엔드포인트 개수(2개), 카드 모양(회차 카드 통일)은
2026-09-22에 결정됐다.
