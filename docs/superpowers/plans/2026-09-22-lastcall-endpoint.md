# 라스트콜 전용 엔드포인트 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 라스트콜(임박 공연)이 "제일 싼 100건"이 아니라 "공연이 임박한 회차"를 회차시각 순으로 보여주도록 전용 엔드포인트 2개를 만들고 화면을 갈아끼운다.

**Architecture:** 매물 검색(`GET /api/search/listings`, `PRICE_ASC` 전용, `limit=100` 단발 호출)에 의존하던 것을 끊는다. 공연×회차 단위 목록(`GET /api/performances/lastcall`, 회차시각 오름차순 + 키셋 커서)과 달력 밀도(`GET /api/performances/lastcall/calendar`, 일자별 회차 수) 둘로 가른다. 구매 가능 판정 SQL 술어는 한 상수로 단일화해 검색 건수와 라스트콜 건수가 갈라지지 않게 한다.

**Tech Stack:** Spring Boot (Java 21), Spring Data JPA + `JdbcClient` 네이티브 SQL, MySQL, Testcontainers + MockMvc. 프론트는 React 19 + react-router + Tailwind v4, vitest + testing-library.

**Spec:** `docs/superpowers/specs/2026-09-22-lastcall-endpoint-design.md`

**Jira:** S15P21B105-210 · **브랜치:** `fix/S15P21B105-210-lastcall-endpoint` (이미 `origin/develop`에서 생성됨)

## Global Constraints

- 날짜 경계는 전부 `Asia/Seoul`. 상수는 `com.getit.common.time.Kst.ZONE`이고 새로 만들지 않는다.
- 페이지네이션 규약은 `docs/api/trade-api.md` §1.3: `limit` 기본 20·최대 100, 위반은 `422 VALIDATION_FAILED`, 해석 불가 `cursor`는 `400 MALFORMED_REQUEST`.
- HTTP 오류 규약은 `docs/requirements/escrow-order-requirements.md` §1.2: 스키마에 없는 쿼리 파라미터 **400**, 값 부적합 **422**.
- 목록 응답에 `lowestUnitPrice`(더치 현재가)를 **싣지 않는다**(`SRCH-FLT-003`).
- 응답에 D-day 문자열을 **싣지 않는다**. 클라이언트의 `ddayLabel`이 계산한다.
- 화면 문구는 `임박 공연`. `라스트콜`은 라우트·컴포넌트·파일명에만 남는다.
- 브랜드 표기는 `KETIT`. `GETIT`은 패키지·설정 prefix에만 쓴다.
- 상태 어휘를 새로 만들지 않는다. `listing.status`는 기존 값만 쓴다.
- 커밋은 Conventional Commits, 타입 10개만, 한국어 설명에 마침표 없음, 본문에 왜와 실측값. Jira 키는 커밋 메시지에 쓰지 않는다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>`.

---

## File Structure

**백엔드 (신규)**

| 파일 | 책임 |
|---|---|
| `backend/src/main/java/com/getit/listing/ListingSql.java` | 구매 가능 판정 SQL 술어 한 줄. 검색과 라스트콜이 같은 상수를 참조한다 |
| `backend/src/main/java/com/getit/performance/LastcallRepository.java` | 회차 조회·회차별 매물 집계·일자별 회차 집계. `JdbcClient` 네이티브 SQL |
| `backend/src/main/java/com/getit/performance/PerformanceLastcallService.java` | 파라미터 검증, 커서 인코딩, 응답 조립 |
| `backend/src/main/java/com/getit/performance/dto/LastcallResponse.java` | 두 응답 레코드 |

**백엔드 (수정)**

| 파일 | 변경 |
|---|---|
| `backend/src/main/java/com/getit/search/SearchRepository.java:36` | `AVAILABLE` 상수를 `ListingSql.AVAILABLE` 참조로 바꾼다 |
| `backend/src/main/java/com/getit/performance/PerformanceController.java` | 매핑 2개 + 허용 쿼리 파라미터 집합 2개 |

**프론트 (신규)**

| 파일 | 책임 |
|---|---|
| `frontend/src/api/lastcall.ts` | 두 엔드포인트 클라이언트 + 응답 런타임 검증 |
| `frontend/src/features/market/LastcallSessionCard.tsx` | 회차 카드 한 모양 |

**프론트 (수정)**

| 파일 | 변경 |
|---|---|
| `frontend/src/pages/LastcallPage.tsx` | `useListingSearch` 제거, 달력·목록 두 API |
| `frontend/src/features/market/ApiLastcallHero.tsx` | `useListingSearch` 제거, 클라이언트 그룹핑 삭제 |
| `frontend/CLAUDE.md` | 데이터 출처와 카드 한 모양 규칙 |

**문서 (수정)**

| 파일 | 변경 |
|---|---|
| `docs/requirements/performance-catalog-requirements.md` | `PERF-LAST-001~007` 매니페스트·상세·인수조건 |
| `docs/api/performance-catalog-api.md` | 엔드포인트 2개 |

---

## Task 1: 규범 문서 — `PERF-LAST-001~007`과 API 명세

요구사항이 규범 원본이고 API 명세가 여기서 파생된다(루트 `CLAUDE.md`). 그래서 구현보다 먼저 계약을 못박는다. 이 단계에서 `api-diff.py`는 "문서에만 있음 2"를 보고하는데 그게 정상이다 — 아직 구현하지 않았다는 뜻이다.

**Files:**
- Modify: `docs/requirements/performance-catalog-requirements.md` (§3 매니페스트, §7 뒤 새 절, §9 인수 조건)
- Modify: `docs/api/performance-catalog-api.md` (`GET /api/performances/popular` 절 뒤)

**Interfaces:**
- Consumes: 없음 (첫 태스크)
- Produces: `PERF-LAST-001`~`PERF-LAST-007` 요구사항 ID. Task 2~7의 주석과 테스트 `@DisplayName`이 이 ID를 인용한다. 엔드포인트 경로·파라미터·응답 필드명 — Task 3·4·5가 이 계약을 그대로 구현한다

- [ ] **Step 1: 매니페스트 행 7개 추가**

`docs/requirements/performance-catalog-requirements.md` §3의 표에서 `PERF-BROWSE-003` 행 바로 뒤에 넣는다. 이 표는 영문 한 줄 요약이다(기존 행과 같은 형식).

```markdown
| PERF-LAST-001 | The imminent-performance list is keyed by performance and session, ordered by session start time ascending, and is never ordered by price. |
| PERF-LAST-002 | Sessions holding no purchasable listing are excluded from the imminent-performance list. |
| PERF-LAST-003 | Date boundaries are interpreted in Asia/Seoul. `from` is required and `to` is optional; omitting `to` leaves the range unbounded above. |
| PERF-LAST-004 | The list is returned as a cursor page whose `limit` defaults to 20 and is accepted only in 1..100. |
| PERF-LAST-005 | Per-session listing count, lowest NORMAL price, and DUTCH count are computed with the same purchasable predicate as PERF-BROWSE-001, so the per-session counts of one performance sum to that performance's count. |
| PERF-LAST-006 | The imminent-performance list never carries a DUTCH current price. |
| PERF-LAST-007 | Calendar density is the distinct session count per Asia/Seoul date and equals the number of rows the list returns for that same date; dates with no session are omitted. |
```

- [ ] **Step 2: 상세 절 추가**

§7(공연 탐색 요구사항)의 마지막 항목 뒤에 이어 붙인다. 기존 절과 같은 `- **ID** 문장` + 하위 불릿 형식이다.

```markdown
- **PERF-LAST-001** 임박 공연 목록의 단위는 공연×회차이고 정렬은 회차 시작시각 오름차순이다. 타이브레이크는 회차 식별자다.
  - **가격으로 정렬하지 않는다.** 이 조항은 재발 방지다. 예전에 이 화면이 매물 검색(`SRCH-FLT-002`, 낮은가격순 전용)을 `limit=100`으로 빌려 써서, "임박한 100건"이 아니라 "제일 싼 100건"을 보여줬다. 2026-09-22 개발 환경 실측으로 10월 매물 1,303건 중 100건만 노출됐고(100번째 가격 39,000원) 97,000원 매물은 가격순 899번째라 어느 달을 골라도 나오지 않았다.
  - **매물이 아니라 회차가 단위인 이유.** 임박 공연의 뜻이 "이 회차가 곧 마감"이라, 공연으로만 묶으면 서로 다른 회차가 한 줄에 섞인다. 회차를 거치지 않고 공연만 보면 "어느 날 마감인가"를 답할 수 없다.
  - 타이브레이크에 공연 식별자를 더하지 않는다. `performance_session.id`가 테이블 기본키라 전역 유일하므로 `(시작시각, 회차 식별자)`만으로 전순서가 된다.
- **PERF-LAST-002** 구매 가능한 매물이 0건인 회차는 임박 공연 목록에서 뺀다.
  - 살 수 없는 카드를 보여줄 이유가 없다. 판정은 `PERF-LAST-005`와 같은 술어다.
- **PERF-LAST-003** 날짜 경계는 `Asia/Seoul` 기준이다. 시작 경계는 필수이고 끝 경계는 생략할 수 있으며, 생략하면 위쪽 상한이 없다.
  - 상한을 생략하는 호출자는 홈 배너다. "오늘부터 가장 가까운 것 몇 개"가 필요하므로 끝 경계를 지정할 수 없다 — 오늘 공연이 없으면 끝 경계를 오늘로 준 조회는 영원히 빈 목록을 돌려준다.
  - 경계는 날짜이고 시각이 아니다. 시작 경계 당일 이미 지난 회차도 포함한다 — 오늘 오전 공연이 오후에 목록에서 사라지면 "오늘 무엇이 있었나"를 알 수 없다.
- **PERF-LAST-004** 임박 공연 목록은 커서 페이지로 돌려주며 `limit` 기본값은 20이고 1 이상 100 이하만 받는다.
  - 규약은 `docs/api/trade-api.md` §1.3을 그대로 쓴다. 이 문서가 다시 정의하지 않는다.
  - 한 응답에 한 달을 담지 않는다. 2026-09-22 실측으로 10월은 공연×회차 1,303행이고 하루 최대 124행이다.
- **PERF-LAST-005** 회차별 구매 가능 매물 수와 `NORMAL` 최저 공개가, `DUTCH` 매물 수는 `PERF-BROWSE-001`과 같은 술어로 센다.
  - **한 공연의 회차별 매물 수 합은 그 공연의 매물 수와 같다.** 술어를 따로 쓰면 화면마다 다른 숫자가 나온다 — `PERF-BROWSE-003`이 장르 탭에서 같은 경고를 한다.
  - `NORMAL` 매물이 없으면 최저가는 값 없음이다. 0이나 정가로 대체하지 않는다(`PERF-BROWSE-001`).
- **PERF-LAST-006** 임박 공연 목록은 `DUTCH` 현재가를 싣지 않는다.
  - 더치 현재가는 조회 시각의 함수라(`SRCH-FLT-003`) 목록에 실으면 새로고침마다 값이 바뀐다. 더치 매물이 있다는 사실은 건수로만 싣는다.
- **PERF-LAST-007** 달력 밀도는 `Asia/Seoul` 날짜별 distinct 회차 수이며, 그 값은 같은 날짜로 목록을 조회했을 때의 총 행 수와 같다. 회차가 0건인 날짜는 응답에서 생략한다.
  - **세는 축은 회차다. 매물이 아니다.** 예전에 매물 수를 세서 날짜 제목이 `3건`인데 카드는 두 장이던 결함이 있었다. 화면이 세는 것과 응답이 세는 것이 같아야 어느 쪽이 맞는지 물을 일이 없다.
  - 0건인 날짜를 실어 보내지 않는다. 달력은 0을 그리지 않으므로 클라이언트가 걸러내는 일만 늘어난다.
```

- [ ] **Step 3: 인수 조건 행 7개 추가**

§9의 표 끝에 넣는다. 열은 `| ID | 조건 | 동작 | 기대 |`다.

```markdown
| AC-PERF-LAST-001 | 회차 A(2026-10-07 14:00), B(2026-10-05 19:00), C(2026-10-07 14:00, A보다 큰 식별자)가 각각 구매 가능 매물 1건씩 보유하고 A의 매물이 97,000원·B가 20,000원 | `from=2026-10-01`, `to=2026-10-31`로 목록 조회 | B, A, C 순으로 나온다. 가격이 가장 높은 A가 B 다음에 오며 가격은 순서에 영향을 주지 않는다 |
| AC-PERF-LAST-002 | 회차 A는 구매 가능 매물 1건, 회차 B는 매물 0건, 회차 C는 `status`가 `AVAILABLE`이 아닌 매물만 1건 | 세 회차를 모두 포함하는 범위로 목록 조회 | A만 나온다. B와 C는 빠진다 |
| AC-PERF-LAST-003 | 2026-10-07 02:00(KST) 회차 A와 2026-10-07 23:00(KST) 회차 B가 각각 구매 가능 매물 보유 | `from=2026-10-07`·`to=2026-10-07`로 한 번, `from=2026-10-07`만 주고 한 번 조회 | 두 조회 모두 A와 B를 담는다. 끝 경계를 생략한 조회는 2026-10-07 이후 회차도 함께 담는다 |
| AC-PERF-LAST-004 | 구매 가능 매물을 가진 회차 3건 | `limit=2`로 조회한 뒤 받은 커서로 다음 페이지를 조회. 이어서 `limit=0`, `limit=101`, `limit=a`로 각각 조회 | 첫 페이지 2건·`hasNext` 참, 둘째 페이지 1건·`hasNext` 거짓이며 세 회차가 겹치거나 빠지지 않는다. `limit` 세 값은 모두 422이고 코드는 `VALIDATION_FAILED`다 |
| AC-PERF-LAST-005 | 공연 P의 회차 A에 `NORMAL` 2건(40,000원·55,000원)과 `DUTCH` 1건, 회차 B에 `DUTCH` 1건만 | 목록을 조회하고 같은 공연을 공연 목록에서도 조회 | A는 매물 3건·최저가 40,000원·더치 1건, B는 매물 1건·더치 1건이며 최저가는 값 없음이다. A와 B의 매물 수 합 4는 공연 목록이 P에 싣는 매물 수와 같다 |
| AC-PERF-LAST-006 | 회차 A에 `DUTCH` 매물 1건 | 목록 조회 후 응답 본문의 키를 확인 | 항목에 `lowestUnitPrice` 키가 없다 |
| AC-PERF-LAST-007 | 2026-10-05에 회차 1건, 2026-10-07에 회차 2건, 2026-10-06에 회차 0건. 모두 구매 가능 매물 보유 | `from=2026-10-01`·`to=2026-10-31`로 달력 조회, 이어 `from=2026-10-07`·`to=2026-10-07`로 목록 조회 | 달력은 10-05가 1, 10-07이 2이고 10-06은 배열에 없다. 10-07 목록의 총 행 수는 달력이 적은 2와 같다 |
```

- [ ] **Step 4: API 명세 추가**

`docs/api/performance-catalog-api.md`의 `### GET /api/performances/popular` 절이 끝나는 곳(필드 표 끝) 바로 뒤에 두 절을 넣는다. 스펙 §4·§5의 계약을 그대로 옮긴다 — 파라미터 표, 예시 JSON, 필드 표, 오류 표. 요구사항 ID를 인용하고 규칙을 다른 말로 다시 쓰지 않는다.

```markdown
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
| `dutchListingCount` | 그 회차의 자동인하 매물 수 |
| `lowestNormalPrice` | 그 회차 `NORMAL` 매물의 최저 공개가. `NORMAL`이 없으면 `null`(`PERF-BROWSE-001`) |

**`lowestUnitPrice`를 싣지 않는다**(`PERF-LAST-006`). 더치 현재가는 조회 시각의 함수라(`SRCH-FLT-003`) 목록에 실으면 새로고침마다 값이 바뀐다.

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
```

- [ ] **Step 5: 문서 검증 4종 실행**

```bash
cd /c/fin && for f in docs/requirements/*.md; do
  awk -F'|' -v F="$f" '
    $2 ~ /^ [A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ | $/,"",id); m[id]++ }
    $2 ~ /^ AC-[A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ AC-| $/,"",id); a[id]++ }
    END { d=0; for(i in m) if(!(i in a)) d++; for(i in a) if(!(i in m)) d++;
          printf "%-50s %d/%d mismatch=%d\n", F, length(m), length(a), d }' "$f"
done
```

기대: `performance-catalog-requirements.md`의 `mismatch=0`이고 ID 수가 이전보다 7 늘어난다.

```bash
cd /c/fin && grep -hoE '^### (GET|POST|PATCH|PUT|DELETE) /api/[^ ]*' docs/api/*.md | sort | uniq -d
```

기대: 출력 없음(경로 중복 0).

```bash
cd /c/fin && grep -rnE 'TB[D]|TO[D]O|미정|추후 결정' docs/requirements docs/api
```

기대: 출력 없음.

```bash
cd /c/fin && python3 backend/tools/api-diff.py
```

기대: **"명세 없음" 0**, "문서에만 있음" 2(방금 추가한 두 엔드포인트). 아직 구현하지 않았으므로 정상이다. Task 3·4가 끝나면 0이 된다.

- [ ] **Step 6: 커밋**

```bash
cd /c/fin && git add docs/requirements/performance-catalog-requirements.md docs/api/performance-catalog-api.md && git commit -F - <<'EOF'
docs: 임박 공연 요구사항 PERF-LAST-001~007과 엔드포인트 2개 명세

라스트콜은 지금까지 요구사항이 0건이었다 — 시안만 보고 만들어진 화면이라 규범이 없었고,
그래서 매물 검색을 빌려 쓰는 구현이 아무 조항도 위반하지 않은 채 들어갔다.

PERF-LAST-001에 "가격으로 정렬하지 않는다"를 박는다. 2026-09-22 개발 환경 실측으로 10월
매물 1,303건 중 100건만 노출됐고(100번째 39,000원) 97,000원 매물은 가격순 899번째였다.
이 조항이 없으면 다음 사람이 다시 검색 API를 빌려 쓴다.

PERF-LAST-005는 회차별 집계가 PERF-BROWSE-001과 같은 술어를 쓰도록 묶는다 — 한 공연의
회차별 매물 수 합이 그 공연의 매물 수와 같아야 화면마다 다른 숫자가 나오지 않는다.

api-diff는 지금 "문서에만 있음 2"다. 구현 전이라 정상이고 "명세 없음"은 0이다.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
```

---

## Task 2: 구매 가능 술어를 한 곳으로 — `ListingSql`

`SearchRepository.AVAILABLE`은 package-private 상수라 `com.getit.performance`에서 쓸 수 없다. 복사하면 `PERF-LAST-005`가 금지한 갈라짐이 일어난다. 상수를 올리고 양쪽이 참조한다.

**Files:**
- Create: `backend/src/main/java/com/getit/listing/ListingSql.java`
- Modify: `backend/src/main/java/com/getit/search/SearchRepository.java:36` (상수 선언과 4곳 사용처)
- Test: `backend/src/test/java/com/getit/listing/ListingSqlTest.java`

**Interfaces:**
- Consumes: 없음
- Produces: `com.getit.listing.ListingSql.AVAILABLE` — `public static final String`, 값 `"l.status = 'AVAILABLE' AND l.deleted_at IS NULL"`. Task 3·4의 SQL이 이 상수를 문자열 연결로 쓴다. 매물 테이블 별칭이 `l`이라는 전제를 담고 있다

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`backend/src/test/java/com/getit/listing/ListingSqlTest.java`

```java
package com.getit.listing;

import static org.assertj.core.api.Assertions.assertThat;

import com.getit.search.SearchRepository;
import java.lang.reflect.Field;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * PERF-LAST-005: 구매 가능 판정 술어는 한 곳에만 있어야 한다. 검색과 라스트콜이 서로
 * 다른 술어를 쓰면 같은 공연을 두고 화면마다 다른 건수가 나온다.
 */
class ListingSqlTest {

    @Test
    @DisplayName("검색 저장소는 자기 술어를 갖지 않고 ListingSql을 참조한다")
    void searchRepositoryReusesTheSharedPredicate() throws Exception {
        Field field = SearchRepository.class.getDeclaredField("AVAILABLE");
        field.setAccessible(true);
        assertThat(field.get(null)).isSameAs(ListingSql.AVAILABLE);
    }

    @Test
    @DisplayName("술어는 매물 별칭 l의 status와 deleted_at을 함께 본다")
    void predicateCoversStatusAndSoftDelete() {
        assertThat(ListingSql.AVAILABLE)
                .contains("l.status = 'AVAILABLE'")
                .contains("l.deleted_at IS NULL");
    }
}
```

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

```bash
cd /c/fin/backend && ./gradlew test --tests 'com.getit.listing.ListingSqlTest'
```

기대: 컴파일 실패. `ListingSql` 심볼을 찾을 수 없다.

- [ ] **Step 3: 상수를 만든다**

`backend/src/main/java/com/getit/listing/ListingSql.java`

```java
package com.getit.listing;

/**
 * 매물 조회 SQL 조각. 여러 도메인이 같은 판정을 써야 하는 것만 여기 둔다.
 *
 * <p>구매 가능 판정이 한 곳에 있어야 하는 이유는 {@code PERF-LAST-005}와
 * {@code PERF-BROWSE-003}이 같은 말로 적고 있다 — 술어를 복사하면 같은 공연을 두고
 * 화면마다 다른 건수가 나오고, 어느 쪽이 맞는지 화면만 보고 알 수 없다.
 */
public final class ListingSql {

    /**
     * 구매 가능한 매물. 매물 테이블 별칭이 {@code l}이라고 전제한다.
     *
     * <p>소프트 삭제를 함께 보는 이유는 {@code deleted_at}이 있는 행의
     * {@code status}가 그대로 남기 때문이다 — 상태만 보면 지워진 매물이 건수에 들어온다.
     */
    public static final String AVAILABLE = "l.status = 'AVAILABLE' AND l.deleted_at IS NULL";

    private ListingSql() {
    }
}
```

- [ ] **Step 4: 검색 저장소가 그것을 참조하게 바꾼다**

`backend/src/main/java/com/getit/search/SearchRepository.java:36`을 바꾼다. 사용처 4곳(75·127·179행 등)은 상수 이름이 그대로라 손대지 않는다.

```java
    static final String AVAILABLE = ListingSql.AVAILABLE;
```

`import com.getit.listing.ListingSql;`를 import 목록에 추가한다.

- [ ] **Step 5: 테스트가 통과하는지, 검색이 깨지지 않았는지 확인한다**

```bash
cd /c/fin/backend && ./gradlew test --tests 'com.getit.listing.ListingSqlTest' --tests 'com.getit.search.*' --tests 'com.getit.performance.*'
```

기대: 전부 PASS. 상수 값이 같으므로 검색·공연 동작은 바뀌지 않는다.

- [ ] **Step 6: 커밋**

```bash
cd /c/fin && git add backend/src/main/java/com/getit/listing/ListingSql.java backend/src/main/java/com/getit/search/SearchRepository.java backend/src/test/java/com/getit/listing/ListingSqlTest.java && git commit -F - <<'EOF'
refactor(search): 구매 가능 매물 술어를 ListingSql로 올린다

라스트콜이 회차 단위로 같은 판정을 해야 하는데, 술어가 SearchRepository의 package-private
상수라 com.getit.performance에서 쓸 수 없었다. 복사하면 PERF-LAST-005가 금지한 갈라짐이
그대로 일어난다 — 한 공연의 회차별 매물 수 합이 그 공연의 매물 수와 달라진다.

값은 그대로이므로 검색·공연 동작은 바뀌지 않는다. 테스트가 리플렉션으로 두 상수가 같은
객체인지 확인해서, 나중에 한쪽만 고치는 일을 막는다.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
```

---

## Task 3: 라스트콜 목록 엔드포인트

**Files:**
- Create: `backend/src/main/java/com/getit/performance/LastcallRepository.java`
- Create: `backend/src/main/java/com/getit/performance/PerformanceLastcallService.java`
- Create: `backend/src/main/java/com/getit/performance/dto/LastcallResponse.java`
- Modify: `backend/src/main/java/com/getit/performance/PerformanceController.java`
- Test: `backend/src/test/java/com/getit/performance/PerformanceLastcallApiTest.java`

**Interfaces:**
- Consumes: `com.getit.listing.ListingSql.AVAILABLE` (Task 2). `com.getit.performance.PerformanceCursorCodec.SessionCursor(Instant startsAt, long id)`와 `encode(SessionCursor)`·`decodeSession(String)` (기존). `com.getit.search.SearchResponse.ListingRollup(long availableCount, Integer lowestNormalPrice, long dutchCount)` (기존). `com.getit.common.page.CursorPage<T>(List<T> items, String nextCursor, boolean hasNext)` (기존). `com.getit.common.time.Kst.ZONE` (기존)
- Produces:
  - `LastcallRepository.SessionRow(long sessionId, long performanceId, Instant startsAt, String title, String genre, String venueName, String posterUrl)`
  - `LastcallRepository.findSessions(Instant fromInclusive, Instant toExclusive, Instant cursorStartsAt, Long cursorId, int fetchSize) : List<SessionRow>`
  - `LastcallRepository.rollupBySession(Collection<Long> sessionIds) : Map<Long, SearchResponse.ListingRollup>`
  - `LastcallResponse.Item(long performanceId, long sessionId, String sessionStartsAt, String title, String genre, String venueName, String posterUrl, long listingCount, long dutchListingCount, Integer lowestNormalPrice)`
  - `PerformanceLastcallService.list(String rawFrom, String rawTo, String rawCursor, String rawLimit) : CursorPage<LastcallResponse.Item>`
  - Task 4가 `LastcallRepository`에 메서드를 더하고 `PerformanceLastcallService`에 `calendar(...)`를 더한다

- [ ] **Step 1: 실패하는 테스트를 쓴다 — 정렬과 가격 무관성**

`backend/src/test/java/com/getit/performance/PerformanceLastcallApiTest.java`

```java
package com.getit.performance;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.getit.TestcontainersConfiguration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;

/** 임박 공연 목록 계약({@code PERF-LAST-001~006}). */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class PerformanceLastcallApiTest {

    private static final long SELLER = 60301L;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcClient jdbcClient;

    @BeforeEach
    void setUp() {
        jdbcClient.sql("DELETE FROM listing_dutch").update();
        jdbcClient.sql("DELETE FROM listing").update();
        jdbcClient.sql("DELETE FROM performance_session").update();
        jdbcClient.sql("DELETE FROM performance").update();
    }

    @Test
    @DisplayName("PERF-LAST-001: 회차시각 오름차순이고 가격은 순서에 영향을 주지 않는다")
    void ordersBySessionStartNotPrice() throws Exception {
        insertPerformance(3228, "위켄드 (The Weeknd)", "대중음악", "고양종합운동장");
        insertPerformance(3229, "레미제라블", "뮤지컬", "블루스퀘어");
        long expensiveLate = insertSession(3228, "2026-10-07 05:00:00");
        long cheapEarly = insertSession(3229, "2026-10-05 10:00:00");
        normal(9001, expensiveLate, 97000);
        normal(9002, cheapEarly, 20000);

        mockMvc.perform(get("/api/performances/lastcall")
                        .param("from", "2026-10-01").param("to", "2026-10-31"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].sessionId").value(cheapEarly))
                .andExpect(jsonPath("$.items[1].sessionId").value(expensiveLate))
                .andExpect(jsonPath("$.items[1].lowestNormalPrice").value(97000))
                .andExpect(jsonPath("$.hasNext").value(false));
    }

    @Test
    @DisplayName("PERF-LAST-002: 구매 가능 매물이 없는 회차는 빠진다")
    void dropsSessionsWithoutPurchasableListing() throws Exception {
        insertPerformance(3230, "빈 공연", "연극", "대학로극장");
        long withListing = insertSession(3230, "2026-10-05 10:00:00");
        long empty = insertSession(3230, "2026-10-06 10:00:00");
        long soldOut = insertSession(3230, "2026-10-07 10:00:00");
        normal(9003, withListing, 30000);
        normal(9004, soldOut, 30000);
        jdbcClient.sql("UPDATE listing SET status = 'SOLD' WHERE id = 9004").update();

        mockMvc.perform(get("/api/performances/lastcall").param("from", "2026-10-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].sessionId").value(withListing));
        assert empty > 0;
    }

    @Test
    @DisplayName("PERF-LAST-005: 회차별 집계는 NORMAL 최저가·더치 건수를 따로 센다")
    void rollsUpPerSession() throws Exception {
        insertPerformance(3231, "집계 공연", "뮤지컬", "예술의전당");
        long mixed = insertSession(3231, "2026-10-05 10:00:00");
        long dutchOnly = insertSession(3231, "2026-10-06 10:00:00");
        normal(9005, mixed, 40000);
        normal(9006, mixed, 55000);
        dutch(9007, mixed);
        dutch(9008, dutchOnly);

        mockMvc.perform(get("/api/performances/lastcall").param("from", "2026-10-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].listingCount").value(3))
                .andExpect(jsonPath("$.items[0].lowestNormalPrice").value(40000))
                .andExpect(jsonPath("$.items[0].dutchListingCount").value(1))
                .andExpect(jsonPath("$.items[1].listingCount").value(1))
                .andExpect(jsonPath("$.items[1].lowestNormalPrice").doesNotExist())
                .andExpect(jsonPath("$.items[1].dutchListingCount").value(1));
    }

    @Test
    @DisplayName("PERF-LAST-006: 응답에 더치 현재가가 없다")
    void neverCarriesDutchCurrentPrice() throws Exception {
        insertPerformance(3232, "더치 공연", "대중음악", "올림픽홀");
        long session = insertSession(3232, "2026-10-05 10:00:00");
        dutch(9009, session);

        mockMvc.perform(get("/api/performances/lastcall").param("from", "2026-10-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].lowestUnitPrice").doesNotExist());
    }

    @Test
    @DisplayName("PERF-LAST-003: from만 주면 상한이 없고 당일 이미 지난 회차도 담는다")
    void treatsBoundariesAsKstDates() throws Exception {
        insertPerformance(3233, "경계 공연", "연극", "소극장");
        // 2026-10-07 02:00 KST = 2026-10-06 17:00 UTC
        long earlyKst = insertSession(3233, "2026-10-06 17:00:00");
        // 2026-10-07 23:00 KST = 2026-10-07 14:00 UTC
        long lateKst = insertSession(3233, "2026-10-07 14:00:00");
        long nextMonth = insertSession(3233, "2026-11-01 05:00:00");
        normal(9010, earlyKst, 10000);
        normal(9011, lateKst, 10000);
        normal(9012, nextMonth, 10000);

        mockMvc.perform(get("/api/performances/lastcall")
                        .param("from", "2026-10-07").param("to", "2026-10-07"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].sessionId").value(earlyKst))
                .andExpect(jsonPath("$.items[1].sessionId").value(lateKst));

        mockMvc.perform(get("/api/performances/lastcall").param("from", "2026-10-07"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(3)))
                .andExpect(jsonPath("$.items[2].sessionId").value(nextMonth));
    }

    @Test
    @DisplayName("PERF-LAST-004: limit으로 쪼갠 두 페이지가 겹치거나 빠지지 않는다")
    void pagesWithKeysetCursor() throws Exception {
        insertPerformance(3234, "페이지 공연", "연극", "소극장");
        long a = insertSession(3234, "2026-10-05 10:00:00");
        long b = insertSession(3234, "2026-10-06 10:00:00");
        long c = insertSession(3234, "2026-10-07 10:00:00");
        normal(9013, a, 10000);
        normal(9014, b, 10000);
        normal(9015, c, 10000);

        String body = mockMvc.perform(get("/api/performances/lastcall")
                        .param("from", "2026-10-01").param("limit", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].sessionId").value(a))
                .andExpect(jsonPath("$.items[1].sessionId").value(b))
                .andExpect(jsonPath("$.hasNext").value(true))
                .andReturn().getResponse().getContentAsString();
        String cursor = body.replaceAll(".*\"nextCursor\":\"([^\"]+)\".*", "$1");

        mockMvc.perform(get("/api/performances/lastcall")
                        .param("from", "2026-10-01").param("limit", "2").param("cursor", cursor))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].sessionId").value(c))
                .andExpect(jsonPath("$.hasNext").value(false));
    }

    @Test
    @DisplayName("PERF-LAST-004: limit 범위 위반과 날짜 오류는 422, 모르는 파라미터는 400")
    void rejectsBadParameters() throws Exception {
        mockMvc.perform(get("/api/performances/lastcall").param("from", "2026-10-01").param("limit", "0"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        mockMvc.perform(get("/api/performances/lastcall").param("from", "2026-10-01").param("limit", "101"))
                .andExpect(status().isUnprocessableEntity());
        mockMvc.perform(get("/api/performances/lastcall").param("from", "2026-10-01").param("limit", "a"))
                .andExpect(status().isUnprocessableEntity());
        mockMvc.perform(get("/api/performances/lastcall"))
                .andExpect(status().isUnprocessableEntity());
        mockMvc.perform(get("/api/performances/lastcall").param("from", "2026-13-01"))
                .andExpect(status().isUnprocessableEntity());
        mockMvc.perform(get("/api/performances/lastcall")
                        .param("from", "2026-10-31").param("to", "2026-10-01"))
                .andExpect(status().isUnprocessableEntity());
        mockMvc.perform(get("/api/performances/lastcall").param("from", "2026-10-01").param("sort", "PRICE_ASC"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MALFORMED_REQUEST"));
        mockMvc.perform(get("/api/performances/lastcall").param("from", "2026-10-01").param("cursor", "!!!"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MALFORMED_REQUEST"));
    }

    private void insertPerformance(long id, String title, String genre, String venueName) {
        jdbcClient.sql("""
                INSERT INTO performance (
                    id, kopis_id, title, genre, venue_name, poster_url,
                    starts_on, ends_on, seat_grade_parsed, seat_grade_prices, created_at, updated_at)
                VALUES (:id, :kopisId, :title, :genre, :venueName, 'https://example.com/p.jpg',
                    '2026-10-01', '2026-11-30', FALSE, '{}', NOW(6), NOW(6))
                """)
                .param("id", id).param("kopisId", "PF" + id).param("title", title)
                .param("genre", genre).param("venueName", venueName).update();
    }

    /** {@code startsAt}은 UTC다. KST 경계를 시험하려면 9시간을 직접 빼서 넣는다. */
    private long insertSession(long performanceId, String startsAtUtc) {
        jdbcClient.sql("""
                INSERT INTO performance_session (performance_id, starts_at, created_at)
                VALUES (:performanceId, :startsAt, NOW(6))
                """)
                .param("performanceId", performanceId).param("startsAt", startsAtUtc).update();
        return jdbcClient.sql("SELECT LAST_INSERT_ID()").query(Long.class).single();
    }

    private void normal(long id, long session, int price) {
        jdbcClient.sql("""
                INSERT INTO listing (id,seller_id,session_id,type,quantity,seat_type,seat_grade,floor,zone,row_no,
                  seat_numbers,seller_attested_adjacent,delivery,price,face_value,negotiable,status,version,
                  created_at,updated_at)
                VALUES (:id,:seller,:session,'NORMAL',2,'RESERVED','VIP',1,'A','12','[8,9]',TRUE,
                  '["PIN"]',:price,150000,FALSE,'AVAILABLE',0,NOW(6),NOW(6))
                """)
                .param("id", id).param("seller", SELLER).param("session", session).param("price", price).update();
    }

    private void dutch(long id, long session) {
        jdbcClient.sql("""
                INSERT INTO listing (id,seller_id,session_id,type,quantity,seat_type,seat_grade,floor,zone,row_no,
                  seat_numbers,seller_attested_adjacent,delivery,price,face_value,negotiable,status,version,
                  created_at,updated_at)
                VALUES (:id,:seller,:session,'DUTCH',2,'RESERVED','VIP',1,'A','12','[8,9]',TRUE,
                  '["PIN"]',NULL,150000,FALSE,'AVAILABLE',0,NOW(6),NOW(6))
                """)
                .param("id", id).param("seller", SELLER).param("session", session).update();
        jdbcClient.sql("""
                INSERT INTO listing_dutch VALUES (:id,50000,15000,5000,10,DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 51 MINUTE))
                """).param("id", id).update();
    }
}
```

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

```bash
cd /c/fin/backend && ./gradlew test --tests 'com.getit.performance.PerformanceLastcallApiTest'
```

기대: 모든 테스트가 404로 실패한다. 엔드포인트가 없다.

- [ ] **Step 3: 응답 레코드를 만든다**

`backend/src/main/java/com/getit/performance/dto/LastcallResponse.java`

```java
package com.getit.performance.dto;

import java.util.List;

/**
 * 임박 공연 응답({@code PERF-LAST-001~007}).
 *
 * <p>{@code lowestUnitPrice}(더치 현재가)를 담는 필드가 없는 것은 실수가 아니라 계약이다
 * ({@code PERF-LAST-006}) — 조회 시각의 함수라 목록에 실으면 새로고침마다 값이 바뀐다.
 * D-day 문자열도 없다. 23:30 공연과 00:30 공연이 오늘과 내일로 갈리는 규칙은 표시 규칙이라
 * 클라이언트가 갖는다.
 */
public final class LastcallResponse {

    /**
     * @param sessionStartsAt  KST 오프셋을 붙인 ISO-8601 문자열
     * @param listingCount     그 <b>회차</b>의 구매 가능 매물 수. 공연 전체가 아니다
     * @param lowestNormalPrice {@code NORMAL} 매물이 없으면 {@code null}. 0이나 정가로
     *                          대체하지 않는다({@code PERF-BROWSE-001})
     */
    public record Item(long performanceId, long sessionId, String sessionStartsAt, String title,
            String genre, String venueName, String posterUrl,
            long listingCount, long dutchListingCount, Integer lowestNormalPrice) {
    }

    /** 달력 밀도. Task 4가 채운다. */
    public record Day(String date, long performanceCount) {
    }

    public record Calendar(List<Day> days) {
    }

    private LastcallResponse() {
    }
}
```

- [ ] **Step 4: 저장소를 만든다**

`backend/src/main/java/com/getit/performance/LastcallRepository.java`

```java
package com.getit.performance;

import com.getit.listing.ListingSql;
import com.getit.search.SearchResponse;
import java.time.Instant;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 임박 공연 조회. {@code JdbcClient}를 쓰는 이유는 회차별 집계가 JPQL로 표현하기 어려운
 * 조건부 집계({@code MIN(CASE WHEN ...)})이고, 구매 가능 술어를 검색과 문자열로 공유해야
 * 하기 때문이다({@code PERF-LAST-005}).
 *
 * <p>{@code SearchRepository}에 넣지 않는다 — 이미 큰 파일이고 "검색"이 라스트콜 쿼리를
 * 소유하는 것은 경계가 맞지 않는다. 공유하는 것은 {@link ListingSql#AVAILABLE} 한 줄이다.
 */
@Repository
public class LastcallRepository {

    private final JdbcClient jdbc;

    public LastcallRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record SessionRow(long sessionId, long performanceId, Instant startsAt, String title,
            String genre, String venueName, String posterUrl) {
    }

    /**
     * 구매 가능 매물이 1건 이상인 회차를 시작시각 오름차순으로 돌려준다
     * ({@code PERF-LAST-001}, {@code PERF-LAST-002}).
     *
     * <p>정렬 키가 {@code (starts_at, id)}뿐인 이유는 {@code performance_session.id}가
     * 테이블 기본키라 전역 유일해서다. 공연 식별자를 타이브레이크에 더하지 않는다.
     *
     * @param toExclusive     끝 경계. {@code null}이면 상한 없음({@code PERF-LAST-003})
     * @param cursorStartsAt  {@code null}이면 첫 페이지
     * @param fetchSize       {@code limit + 1}을 넘긴다. 호출부가 다음 페이지 존재를 판단한다
     */
    public List<SessionRow> findSessions(Instant fromInclusive, Instant toExclusive,
            Instant cursorStartsAt, Long cursorId, int fetchSize) {
        String sql = """
                SELECT s.id AS session_id, s.performance_id AS performance_id, s.starts_at AS starts_at,
                  p.title AS title, p.genre AS genre, p.venue_name AS venue_name, p.poster_url AS poster_url
                FROM performance_session s
                JOIN performance p ON p.id = s.performance_id
                WHERE s.starts_at >= :fromInclusive
                  AND (:toExclusive IS NULL OR s.starts_at < :toExclusive)
                  AND (:cursorStartsAt IS NULL
                       OR s.starts_at > :cursorStartsAt
                       OR (s.starts_at = :cursorStartsAt AND s.id > :cursorId))
                  AND EXISTS (SELECT 1 FROM listing l WHERE l.session_id = s.id AND
                """ + ListingSql.AVAILABLE + """
                )
                ORDER BY s.starts_at ASC, s.id ASC
                LIMIT :fetchSize
                """;
        return jdbc.sql(sql)
                .param("fromInclusive", fromInclusive)
                .param("toExclusive", toExclusive)
                .param("cursorStartsAt", cursorStartsAt)
                .param("cursorId", cursorId)
                .param("fetchSize", fetchSize)
                .query((rs, rowNum) -> new SessionRow(
                        rs.getLong("session_id"),
                        rs.getLong("performance_id"),
                        rs.getTimestamp("starts_at").toInstant(),
                        rs.getString("title"),
                        rs.getString("genre"),
                        rs.getString("venue_name"),
                        rs.getString("poster_url")))
                .list();
    }

    /**
     * 회차별 매물 집계({@code PERF-LAST-005}). 술어와 집계식이
     * {@code SearchRepository#rollupByPerformance}와 같으므로 한 공연의 회차별 건수 합은
     * 그 공연의 건수와 같다. 매물이 0건인 회차는 키가 없다.
     */
    public Map<Long, SearchResponse.ListingRollup> rollupBySession(Collection<Long> sessionIds) {
        if (sessionIds.isEmpty()) {
            return Map.of();
        }
        String sql = """
                SELECT l.session_id AS session_id,
                  COUNT(*) AS available_count,
                  MIN(CASE WHEN l.type = 'NORMAL' THEN l.price END) AS lowest_normal_price,
                  SUM(CASE WHEN l.type = 'DUTCH' THEN 1 ELSE 0 END) AS dutch_count
                FROM listing l
                WHERE l.session_id IN (:sessionIds) AND
                """ + ListingSql.AVAILABLE + " GROUP BY l.session_id";
        Map<Long, SearchResponse.ListingRollup> result = new LinkedHashMap<>();
        jdbc.sql(sql).param("sessionIds", sessionIds)
                .query((rs, rowNum) -> Map.entry(rs.getLong("session_id"),
                        new SearchResponse.ListingRollup(rs.getLong("available_count"),
                                rs.getObject("lowest_normal_price", Integer.class),
                                rs.getLong("dutch_count"))))
                .list()
                .forEach(row -> result.put(row.getKey(), row.getValue()));
        return result;
    }
}
```

- [ ] **Step 5: 서비스를 만든다**

`backend/src/main/java/com/getit/performance/PerformanceLastcallService.java`

```java
package com.getit.performance;

import com.getit.common.error.ApiException;
import com.getit.common.error.FieldErrorItem;
import com.getit.common.page.CursorPage;
import com.getit.common.time.Kst;
import com.getit.performance.PerformanceCursorCodec.SessionCursor;
import com.getit.performance.dto.LastcallResponse;
import com.getit.search.SearchResponse;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 임박 공연({@code PERF-LAST-001~007}).
 *
 * <p>{@code PerformanceShelfService}에 얹지 않는다 — 그건 "내 선반"(최근 본 공연·찜)이라
 * 회원 축이고 이쪽은 공개·회차 축이다.
 *
 * <p>커서 코덱을 새로 만들지 않고 {@link PerformanceCursorCodec}의 {@code SessionCursor}를
 * 쓴다. 정렬 키가 {@code (startsAt, id)}로 같아서다.
 */
@Service
public class PerformanceLastcallService {

    private static final int DEFAULT_LIMIT = 20;
    private static final int MAX_LIMIT = 100;

    private final LastcallRepository repository;
    private final PerformanceCursorCodec cursorCodec;

    public PerformanceLastcallService(LastcallRepository repository, PerformanceCursorCodec cursorCodec) {
        this.repository = repository;
        this.cursorCodec = cursorCodec;
    }

    @Transactional(readOnly = true)
    public CursorPage<LastcallResponse.Item> list(String rawFrom, String rawTo, String rawCursor, String rawLimit) {
        LocalDate from = requireDate(rawFrom, "from");
        LocalDate to = optionalDate(rawTo, "to");
        requireOrder(from, to);
        int limit = parseLimit(rawLimit);
        SessionCursor cursor = cursorCodec.decodeSession(rawCursor);

        List<LastcallRepository.SessionRow> fetched = repository.findSessions(
                startOfDay(from),
                to == null ? null : startOfDay(to.plusDays(1)),
                cursor == null ? null : cursor.startsAt(),
                cursor == null ? null : cursor.id(),
                limit + 1);

        boolean hasNext = fetched.size() > limit;
        List<LastcallRepository.SessionRow> rows = hasNext ? fetched.subList(0, limit) : fetched;
        Map<Long, SearchResponse.ListingRollup> rollups =
                repository.rollupBySession(rows.stream().map(LastcallRepository.SessionRow::sessionId).toList());

        List<LastcallResponse.Item> items = rows.stream().map(row -> {
            SearchResponse.ListingRollup rollup =
                    rollups.getOrDefault(row.sessionId(), SearchResponse.ListingRollup.EMPTY);
            return new LastcallResponse.Item(row.performanceId(), row.sessionId(),
                    Kst.format(row.startsAt()), row.title(), row.genre(), row.venueName(), row.posterUrl(),
                    rollup.availableCount(), rollup.dutchCount(), rollup.lowestNormalPrice());
        }).toList();

        String nextCursor = hasNext
                ? cursorCodec.encode(new SessionCursor(rows.getLast().startsAt(), rows.getLast().sessionId()))
                : null;
        return new CursorPage<>(items, nextCursor, hasNext);
    }

    private Instant startOfDay(LocalDate date) {
        return date.atStartOfDay(Kst.ZONE).toInstant();
    }

    LocalDate requireDate(String raw, String field) {
        if (raw == null || raw.isBlank()) {
            throw ApiException.validation(List.of(new FieldErrorItem(
                    field, "REQUIRED", "조회 시작 날짜를 입력해 주세요.")));
        }
        return parseDate(raw, field);
    }

    LocalDate optionalDate(String raw, String field) {
        return raw == null || raw.isBlank() ? null : parseDate(raw, field);
    }

    private LocalDate parseDate(String raw, String field) {
        try {
            return LocalDate.parse(raw);
        } catch (DateTimeParseException e) {
            throw ApiException.validation(List.of(new FieldErrorItem(
                    field, "FORMAT", "날짜는 YYYY-MM-DD 형식으로 입력해 주세요.")));
        }
    }

    void requireOrder(LocalDate from, LocalDate to) {
        if (to != null && from.isAfter(to)) {
            throw ApiException.validation(List.of(new FieldErrorItem(
                    "to", "RANGE", "끝 날짜는 시작 날짜와 같거나 그보다 뒤여야 합니다.")));
        }
    }

    private int parseLimit(String raw) {
        if (raw == null) {
            return DEFAULT_LIMIT;
        }
        int limit;
        try {
            limit = Integer.parseInt(raw);
        } catch (NumberFormatException e) {
            throw invalidLimit();
        }
        if (limit < 1 || limit > MAX_LIMIT) {
            throw invalidLimit();
        }
        return limit;
    }

    private ApiException invalidLimit() {
        return ApiException.validation(List.of(new FieldErrorItem(
                "limit", "RANGE", "조회 개수는 1 이상 100 이하로 입력해 주세요.")));
    }
}
```

- [ ] **Step 6: 컨트롤러 매핑을 더한다**

`PerformanceController.java`의 필드·상수·매핑 세 곳을 고친다.

상수 블록(55~65행 근처)에 추가:

```java
    private static final Set<String> LASTCALL_QUERY_PARAMETERS = Set.of("from", "to", "cursor", "limit");
```

생성자와 필드에 `PerformanceLastcallService lastcallService`를 더한다(기존 생성자 인자 뒤에 붙인다).

`getPopular` 매핑 뒤에 추가:

```java
    /**
     * 임박 공연 목록({@code PERF-LAST-001}). 가격으로 정렬하지 않는다 — 예전에 이 화면이
     * 매물 검색을 빌려 써서 "제일 싼 100건"을 보여줬다.
     */
    @GetMapping("/lastcall")
    @SecurityRequirements
    @Operation(summary = "임박 공연 조회", description = "공연일이 가까운 회차를 이른 것부터 돌려줍니다. 구매 가능한 매물이 있는 회차만 담습니다.")
    public CursorPage<LastcallResponse.Item> getLastcall(
            @Parameter(description = "조회 시작 날짜(Asia/Seoul)", required = true, example = "2026-10-01")
            @RequestParam(required = false) String from,
            @Parameter(description = "조회 끝 날짜. 생략하면 상한 없음", example = "2026-10-31")
            @RequestParam(required = false) String to,
            @Parameter(description = "이전 응답의 불투명 커서")
            @RequestParam(required = false) String cursor,
            @Parameter(description = "조회 개수, 기본 20·최대 100", example = "20")
            @RequestParam(required = false) String limit,
            HttpServletRequest request) {
        requireOnly(request, LASTCALL_QUERY_PARAMETERS);
        return lastcallService.list(from, to, cursor, limit);
    }
```

import에 `com.getit.performance.dto.LastcallResponse`를 더한다.

- [ ] **Step 7: 테스트가 통과하는지 확인한다**

```bash
cd /c/fin/backend && ./gradlew test --tests 'com.getit.performance.PerformanceLastcallApiTest'
```

기대: 7개 테스트 전부 PASS.

- [ ] **Step 8: 명세와 구현이 맞는지 확인한다**

```bash
cd /c/fin && python3 backend/tools/api-diff.py
```

기대: "명세 없음" 0. "문서에만 있음"이 2에서 1로 줄어든다(달력은 Task 4).

- [ ] **Step 9: 커밋**

```bash
cd /c/fin && git add backend/src/main/java/com/getit/performance/ backend/src/test/java/com/getit/performance/PerformanceLastcallApiTest.java && git commit -F - <<'EOF'
feat(market): 임박 공연 목록 엔드포인트를 회차시각 순으로 신설

GET /api/performances/lastcall. 공연×회차 단위로 회차시각 오름차순이고 구매 가능 매물이
0건인 회차는 뺀다(PERF-LAST-001·002).

커서 코덱을 새로 만들지 않고 PerformanceCursorCodec의 SessionCursor를 쓴다. 정렬 키가
(startsAt, id)로 같고, performance_session.id가 테이블 기본키라 전역 유일해서 공연 식별자를
타이브레이크에 더할 필요가 없다.

회차별 집계는 ListingSql.AVAILABLE을 검색과 공유한다(PERF-LAST-005). 집계식도
SearchRepository.rollupByPerformance와 같게 두어, 한 공연의 회차별 건수 합이 그 공연의
건수와 같다.

응답에 lowestUnitPrice를 넣지 않는다(PERF-LAST-006) — 더치 현재가는 조회 시각의 함수라
목록에 실으면 새로고침마다 값이 바뀐다.

api-diff: 명세 없음 0, 문서에만 있음 1(달력 미구현).

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
```

---

## Task 4: 달력 밀도 엔드포인트

**Files:**
- Modify: `backend/src/main/java/com/getit/performance/LastcallRepository.java` (메서드 1개 추가)
- Modify: `backend/src/main/java/com/getit/performance/PerformanceLastcallService.java` (메서드 1개 추가)
- Modify: `backend/src/main/java/com/getit/performance/PerformanceController.java` (매핑 1개 + 상수 1개)
- Test: `backend/src/test/java/com/getit/performance/PerformanceLastcallCalendarApiTest.java`

**Interfaces:**
- Consumes: Task 3의 `LastcallRepository`, `PerformanceLastcallService`(`requireDate`·`optionalDate`·`requireOrder`는 package-private이라 같은 클래스에서 재사용), `LastcallResponse.Day`·`LastcallResponse.Calendar`
- Produces:
  - `LastcallRepository.countByKstDate(Instant fromInclusive, Instant toExclusive) : List<LastcallResponse.Day>`
  - `PerformanceLastcallService.calendar(String rawFrom, String rawTo) : LastcallResponse.Calendar`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`backend/src/test/java/com/getit/performance/PerformanceLastcallCalendarApiTest.java`

```java
package com.getit.performance;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.getit.TestcontainersConfiguration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;

/** 달력 밀도 계약({@code PERF-LAST-007}). */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class PerformanceLastcallCalendarApiTest {

    private static final long SELLER = 60401L;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcClient jdbcClient;

    @BeforeEach
    void setUp() {
        jdbcClient.sql("DELETE FROM listing_dutch").update();
        jdbcClient.sql("DELETE FROM listing").update();
        jdbcClient.sql("DELETE FROM performance_session").update();
        jdbcClient.sql("DELETE FROM performance").update();
    }

    @Test
    @DisplayName("PERF-LAST-007: 날짜별 회차 수를 세고 0건인 날짜는 생략하며 목록 행 수와 같다")
    void countsSessionsPerKstDateAndMatchesTheList() throws Exception {
        insertPerformance(3301, "달력 공연", "연극", "소극장");
        long oct05 = insertSession(3301, "2026-10-05 01:00:00");
        long oct07a = insertSession(3301, "2026-10-06 17:00:00");
        long oct07b = insertSession(3301, "2026-10-07 14:00:00");
        long oct06Empty = insertSession(3301, "2026-10-06 01:00:00");
        normal(9101, oct05);
        normal(9102, oct07a);
        normal(9103, oct07b);

        mockMvc.perform(get("/api/performances/lastcall/calendar")
                        .param("from", "2026-10-01").param("to", "2026-10-31"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.days", hasSize(2)))
                .andExpect(jsonPath("$.days[0].date").value("2026-10-05"))
                .andExpect(jsonPath("$.days[0].performanceCount").value(1))
                .andExpect(jsonPath("$.days[1].date").value("2026-10-07"))
                .andExpect(jsonPath("$.days[1].performanceCount").value(2));

        // 달력이 적은 2가 그 날짜 목록의 총 행 수와 같아야 한다.
        mockMvc.perform(get("/api/performances/lastcall")
                        .param("from", "2026-10-07").param("to", "2026-10-07"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)));
        assert oct06Empty > 0;
    }

    @Test
    @DisplayName("PERF-LAST-007: 범위 92일 초과·경계 누락은 422, cursor·limit은 400")
    void rejectsBadParameters() throws Exception {
        mockMvc.perform(get("/api/performances/lastcall/calendar").param("from", "2026-10-01"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        mockMvc.perform(get("/api/performances/lastcall/calendar").param("to", "2026-10-31"))
                .andExpect(status().isUnprocessableEntity());
        mockMvc.perform(get("/api/performances/lastcall/calendar")
                        .param("from", "2026-10-31").param("to", "2026-10-01"))
                .andExpect(status().isUnprocessableEntity());
        // 2026-10-01부터 92일은 2026-12-31이므로 경계가 통과하고 하루 더는 실패한다.
        mockMvc.perform(get("/api/performances/lastcall/calendar")
                        .param("from", "2026-10-01").param("to", "2026-12-31"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/performances/lastcall/calendar")
                        .param("from", "2026-10-01").param("to", "2027-01-01"))
                .andExpect(status().isUnprocessableEntity());
        mockMvc.perform(get("/api/performances/lastcall/calendar")
                        .param("from", "2026-10-01").param("to", "2026-10-31").param("limit", "20"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MALFORMED_REQUEST"));
    }

    private void insertPerformance(long id, String title, String genre, String venueName) {
        jdbcClient.sql("""
                INSERT INTO performance (
                    id, kopis_id, title, genre, venue_name, poster_url,
                    starts_on, ends_on, seat_grade_parsed, seat_grade_prices, created_at, updated_at)
                VALUES (:id, :kopisId, :title, :genre, :venueName, 'https://example.com/p.jpg',
                    '2026-10-01', '2026-11-30', FALSE, '{}', NOW(6), NOW(6))
                """)
                .param("id", id).param("kopisId", "PF" + id).param("title", title)
                .param("genre", genre).param("venueName", venueName).update();
    }

    /** {@code startsAt}은 UTC다. 2026-10-06 17:00 UTC는 KST로 2026-10-07 02:00이다. */
    private long insertSession(long performanceId, String startsAtUtc) {
        jdbcClient.sql("""
                INSERT INTO performance_session (performance_id, starts_at, created_at)
                VALUES (:performanceId, :startsAt, NOW(6))
                """)
                .param("performanceId", performanceId).param("startsAt", startsAtUtc).update();
        return jdbcClient.sql("SELECT LAST_INSERT_ID()").query(Long.class).single();
    }

    private void normal(long id, long session) {
        jdbcClient.sql("""
                INSERT INTO listing (id,seller_id,session_id,type,quantity,seat_type,seat_grade,floor,zone,row_no,
                  seat_numbers,seller_attested_adjacent,delivery,price,face_value,negotiable,status,version,
                  created_at,updated_at)
                VALUES (:id,:seller,:session,'NORMAL',2,'RESERVED','VIP',1,'A','12','[8,9]',TRUE,
                  '["PIN"]',30000,150000,FALSE,'AVAILABLE',0,NOW(6),NOW(6))
                """)
                .param("id", id).param("seller", SELLER).param("session", session).update();
    }
}
```

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

```bash
cd /c/fin/backend && ./gradlew test --tests 'com.getit.performance.PerformanceLastcallCalendarApiTest'
```

기대: 404로 실패.

- [ ] **Step 3: 집계 쿼리를 더한다**

`LastcallRepository`에 메서드를 추가한다. import에 `com.getit.performance.dto.LastcallResponse`를 더한다.

```java
    /**
     * KST 날짜별 distinct 회차 수({@code PERF-LAST-007}). 회차가 0건인 날짜는 행이 없다.
     *
     * <p>KST 오프셋을 애플리케이션이 초로 계산해 바인딩한다. DB 세션 타임존에 의존하지
     * 않는 것은 {@code SearchRepository}가 시간대 버킷을 만드는 방식과 같다.
     */
    public List<LastcallResponse.Day> countByKstDate(Instant fromInclusive, Instant toExclusive) {
        long kstOffsetSeconds = Kst.ZONE.getRules().getOffset(fromInclusive).getTotalSeconds();
        String sql = """
                SELECT DATE(TIMESTAMPADD(SECOND, :kstOffset, s.starts_at)) AS kst_date,
                  COUNT(DISTINCT s.id) AS session_count
                FROM performance_session s
                WHERE s.starts_at >= :fromInclusive AND s.starts_at < :toExclusive
                  AND EXISTS (SELECT 1 FROM listing l WHERE l.session_id = s.id AND
                """ + ListingSql.AVAILABLE + """
                )
                GROUP BY kst_date
                ORDER BY kst_date ASC
                """;
        return jdbc.sql(sql)
                .param("kstOffset", kstOffsetSeconds)
                .param("fromInclusive", fromInclusive)
                .param("toExclusive", toExclusive)
                .query((rs, rowNum) -> new LastcallResponse.Day(
                        rs.getDate("kst_date").toLocalDate().toString(),
                        rs.getLong("session_count")))
                .list();
    }
```

import에 `com.getit.common.time.Kst`를 더한다.

- [ ] **Step 4: 서비스 메서드를 더한다**

`PerformanceLastcallService`에 추가한다.

```java
    /** 달력이 한 화면에 그리는 최대 기간. 상한이 없으면 1년치 집계 쿼리가 열린다. */
    private static final int MAX_CALENDAR_DAYS = 92;

    @Transactional(readOnly = true)
    public LastcallResponse.Calendar calendar(String rawFrom, String rawTo) {
        LocalDate from = requireDate(rawFrom, "from");
        LocalDate to = requireDate(rawTo, "to");
        requireOrder(from, to);
        if (ChronoUnit.DAYS.between(from, to) + 1 > MAX_CALENDAR_DAYS) {
            throw ApiException.validation(List.of(new FieldErrorItem(
                    "to", "RANGE", "조회 기간은 92일 이하로 입력해 주세요.")));
        }
        return new LastcallResponse.Calendar(
                repository.countByKstDate(startOfDay(from), startOfDay(to.plusDays(1))));
    }
```

import에 `java.time.temporal.ChronoUnit`을 더한다.

`requireDate`의 메시지가 `from`·`to` 둘 다에 쓰이므로 문구를 중립적으로 바꾼다.

```java
            throw ApiException.validation(List.of(new FieldErrorItem(
                    field, "REQUIRED", "조회 날짜를 입력해 주세요.")));
```

- [ ] **Step 5: 컨트롤러 매핑을 더한다**

상수 추가:

```java
    private static final Set<String> LASTCALL_CALENDAR_QUERY_PARAMETERS = Set.of("from", "to");
```

`getLastcall` 뒤에 매핑 추가:

```java
    /** 달력 칸 밀도({@code PERF-LAST-007}). 최대 92행이라 페이지를 나누지 않는다. */
    @GetMapping("/lastcall/calendar")
    @SecurityRequirements
    @Operation(summary = "임박 공연 달력 밀도 조회", description = "날짜별 회차 수를 돌려줍니다. 회차가 없는 날짜는 생략합니다.")
    public LastcallResponse.Calendar getLastcallCalendar(
            @Parameter(description = "조회 시작 날짜(Asia/Seoul)", required = true, example = "2026-10-01")
            @RequestParam(required = false) String from,
            @Parameter(description = "조회 끝 날짜(Asia/Seoul). 최대 92일", required = true, example = "2026-10-31")
            @RequestParam(required = false) String to,
            HttpServletRequest request) {
        requireOnly(request, LASTCALL_CALENDAR_QUERY_PARAMETERS);
        return lastcallService.calendar(from, to);
    }
```

**주의:** `/lastcall/calendar`가 `/{performanceId}` 패턴에 먹히지 않는지 확인한다. `/{performanceId}`는 `Long`이라 `lastcall`은 매칭되지 않지만, Spring은 더 구체적인 패턴을 먼저 고른다. Step 6의 테스트가 이것까지 검증한다.

- [ ] **Step 6: 테스트가 통과하는지 확인한다**

```bash
cd /c/fin/backend && ./gradlew test --tests 'com.getit.performance.*'
```

기대: 달력 테스트 2개 PASS, Task 3의 7개도 계속 PASS, 기존 공연 테스트도 PASS(경로 충돌 없음).

- [ ] **Step 7: 명세와 구현 대조**

```bash
cd /c/fin && python3 backend/tools/api-diff.py
```

기대: **"명세 없음" 0, "문서에만 있음" 0.** Task 1에서 문서만 있던 두 엔드포인트가 이제 구현과 맞는다.

- [ ] **Step 8: 커밋**

```bash
cd /c/fin && git add backend/ && git commit -F - <<'EOF'
feat(market): 임박 공연 달력 밀도 엔드포인트를 신설

GET /api/performances/lastcall/calendar. KST 날짜별 distinct 회차 수를 돌려주고 회차가
0건인 날짜는 생략한다(PERF-LAST-007).

달력과 목록을 가른 근거는 계측이다. 2026-09-22 개발 환경 실측으로 10월은 공연×회차가
1,303행이고 하루 최대 124행이라 월 전체를 한 응답에 담을 수 없다.

날짜 경계는 KST 오프셋을 애플리케이션이 초로 계산해 바인딩한다 — DB 세션 타임존에
의존하지 않는 것은 SearchRepository가 시간대 버킷을 만드는 방식과 같다.

범위 상한은 92일이다. 상한이 없으면 1년치 요청 하나로 전 기간을 집계하는 쿼리가 열린다.
cursor·limit은 받지 않는다 — 최대 92행이라 페이지를 나눌 이유가 없다.

api-diff: 명세 없음 0, 문서에만 있음 0.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
```

---

## Task 5: 프론트 API 클라이언트

`src/api/`의 클라이언트는 응답을 런타임 검증한다(`recentListings.ts` 참조). 서버가 계약을 어겼을 때 화면이 `undefined`로 깨지는 대신 `INVALID_RESPONSE`로 실패하게 하는 것이 이 리포의 규칙이다. 그대로 따른다.

**Files:**
- Create: `frontend/src/api/lastcall.ts`
- Test: `frontend/src/api/lastcall.test.ts`

**Interfaces:**
- Consumes: `ApiError`·`apiRequest`·`toQuery` from `frontend/src/api/client.ts` (기존). Task 1·3·4의 응답 계약
- Produces:
  - `LastcallItem = { performanceId: number; sessionId: number; sessionStartsAt: string; title: string; genre: string | null; venueName: string | null; posterUrl: string | null; listingCount: number; dutchListingCount: number; lowestNormalPrice: number | null }`
  - `LastcallPage = { items: LastcallItem[]; nextCursor: string | null; hasNext: boolean }`
  - `LastcallDay = { date: string; performanceCount: number }`
  - `loadLastcall(params: { from: string; to?: string; cursor?: string; limit?: number }, signal?: AbortSignal) : Promise<LastcallPage>`
  - `loadLastcallCalendar(params: { from: string; to: string }, signal?: AbortSignal) : Promise<LastcallDay[]>`
  - Task 6·7이 이 타입과 함수를 쓴다

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`frontend/src/api/lastcall.test.ts`

```ts
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadLastcall, loadLastcallCalendar } from './lastcall'

const item = {
  performanceId: 3228,
  sessionId: 8801,
  sessionStartsAt: '2026-10-07T14:00:00+09:00',
  title: '현대카드 슈퍼콘서트 28, 위켄드 (The Weeknd)',
  genre: '대중음악',
  venueName: '고양종합운동장 주경기장',
  posterUrl: 'https://example.com/p.jpg',
  listingCount: 3,
  dutchListingCount: 1,
  lowestNormalPrice: 97000,
}

const respond = (body: unknown) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }),
  )

afterEach(() => vi.restoreAllMocks())

describe('loadLastcall', () => {
  it('쿼리에 from·to·cursor·limit을 싣는다', async () => {
    const fetchSpy = respond({ items: [item], nextCursor: null, hasNext: false })
    await loadLastcall({ from: '2026-10-01', to: '2026-10-31', cursor: 'abc', limit: 20 })
    const url = String(fetchSpy.mock.calls[0]![0])
    expect(url).toContain('/api/performances/lastcall?')
    expect(url).toContain('from=2026-10-01')
    expect(url).toContain('to=2026-10-31')
    expect(url).toContain('cursor=abc')
    expect(url).toContain('limit=20')
  })

  it('to를 생략하면 쿼리에도 없다 — 배너가 상한 없이 조회한다', async () => {
    const fetchSpy = respond({ items: [], nextCursor: null, hasNext: false })
    await loadLastcall({ from: '2026-09-22', limit: 8 })
    expect(String(fetchSpy.mock.calls[0]![0])).not.toContain('to=')
  })

  it('NORMAL 매물이 없는 회차의 최저가 null을 그대로 지킨다', async () => {
    respond({ items: [{ ...item, lowestNormalPrice: null }], nextCursor: null, hasNext: false })
    const page = await loadLastcall({ from: '2026-10-01' })
    expect(page.items[0]!.lowestNormalPrice).toBeNull()
  })

  it('필수 필드가 빠지면 INVALID_RESPONSE로 실패한다', async () => {
    const { sessionStartsAt, ...broken } = item
    respond({ items: [broken], nextCursor: null, hasNext: false })
    await expect(loadLastcall({ from: '2026-10-01' })).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
    expect(sessionStartsAt).toBeTruthy()
  })

  it('같은 회차가 두 번 오면 INVALID_RESPONSE로 실패한다', async () => {
    respond({ items: [item, item], nextCursor: null, hasNext: false })
    await expect(loadLastcall({ from: '2026-10-01' })).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })

  it('hasNext가 참인데 nextCursor가 없으면 INVALID_RESPONSE로 실패한다', async () => {
    respond({ items: [item], nextCursor: null, hasNext: true })
    await expect(loadLastcall({ from: '2026-10-01' })).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
})

describe('loadLastcallCalendar', () => {
  it('날짜별 건수를 그대로 돌려준다', async () => {
    respond({ days: [{ date: '2026-10-05', performanceCount: 1 }, { date: '2026-10-07', performanceCount: 2 }] })
    const days = await loadLastcallCalendar({ from: '2026-10-01', to: '2026-10-31' })
    expect(days).toEqual([
      { date: '2026-10-05', performanceCount: 1 },
      { date: '2026-10-07', performanceCount: 2 },
    ])
  })

  it('날짜 형식이 어긋나면 INVALID_RESPONSE로 실패한다', async () => {
    respond({ days: [{ date: '10/05/2026', performanceCount: 1 }] })
    await expect(loadLastcallCalendar({ from: '2026-10-01', to: '2026-10-31' }))
      .rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
})
```

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

```bash
cd /c/fin/frontend && npx vitest run src/api/lastcall.test.ts
```

기대: `Failed to resolve import "./lastcall"`.

- [ ] **Step 3: 클라이언트를 만든다**

`frontend/src/api/lastcall.ts`

```ts
import { ApiError, apiRequest, toQuery } from './client'

/**
 * 임박 공연 한 줄. 단위는 매물이 아니라 **공연×회차**다(`PERF-LAST-001`).
 *
 * 더치 현재가(`lowestUnitPrice`)가 없는 것은 계약이다(`PERF-LAST-006`) — 조회 시각의
 * 함수라 목록에 실으면 새로고침마다 값이 바뀐다. D-day도 서버가 주지 않는다.
 */
export type LastcallItem = {
  performanceId: number
  sessionId: number
  sessionStartsAt: string
  title: string
  genre: string | null
  venueName: string | null
  posterUrl: string | null
  listingCount: number
  dutchListingCount: number
  /** `NORMAL` 매물이 없으면 `null`. 0이나 정가로 대체하지 않는다(`PERF-BROWSE-001`) */
  lowestNormalPrice: number | null
}

export type LastcallPage = { items: LastcallItem[]; nextCursor: string | null; hasNext: boolean }

export type LastcallDay = { date: string; performanceCount: number }

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const integer = (value: unknown): value is number => Number.isSafeInteger(value)
const nullableString = (value: unknown): value is string | null => value === null || typeof value === 'string'
const nullableInteger = (value: unknown): value is number | null => value === null || integer(value)
const dateTime = (value: unknown): value is string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value))
const isoDate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))

function invalidResponse(): never {
  throw new ApiError(0, 'INVALID_RESPONSE', '임박 공연 응답 형식을 확인할 수 없습니다.')
}

function mapItem(value: unknown): LastcallItem {
  if (!object(value)) invalidResponse()
  if (
    !integer(value.performanceId) || !integer(value.sessionId) || !dateTime(value.sessionStartsAt)
    || typeof value.title !== 'string' || !nullableString(value.genre) || !nullableString(value.venueName)
    || !nullableString(value.posterUrl)
    || !integer(value.listingCount) || value.listingCount < 1
    || !integer(value.dutchListingCount) || value.dutchListingCount < 0
    || !nullableInteger(value.lowestNormalPrice)
  ) invalidResponse()
  return value as LastcallItem
}

function parsePage(value: unknown): LastcallPage {
  if (!object(value) || !Array.isArray(value.items) || typeof value.hasNext !== 'boolean'
    || !nullableString(value.nextCursor)) invalidResponse()
  // hasNext가 참인데 커서가 없으면 더보기를 눌러도 같은 페이지가 다시 온다.
  if (value.hasNext !== (value.nextCursor !== null)) invalidResponse()
  const items = value.items.map(mapItem)
  if (new Set(items.map((item) => item.sessionId)).size !== items.length) invalidResponse()
  return { items, nextCursor: value.nextCursor, hasNext: value.hasNext }
}

function parseCalendar(value: unknown): LastcallDay[] {
  if (!object(value) || !Array.isArray(value.days)) invalidResponse()
  return value.days.map((day) => {
    if (!object(day) || !isoDate(day.date) || !integer(day.performanceCount) || day.performanceCount < 1) {
      invalidResponse()
    }
    return { date: day.date, performanceCount: day.performanceCount } as LastcallDay
  })
}

/**
 * `to`를 생략하면 상한 없이 조회한다(`PERF-LAST-003`). 홈 배너가 그렇게 쓴다 — 오늘
 * 공연이 없을 때 상한을 오늘로 주면 배너가 영원히 빈다.
 */
export async function loadLastcall(
  params: { from: string; to?: string; cursor?: string; limit?: number },
  signal?: AbortSignal,
): Promise<LastcallPage> {
  return parsePage(await apiRequest<unknown>(`/api/performances/lastcall${toQuery(params)}`, { signal }))
}

export async function loadLastcallCalendar(
  params: { from: string; to: string },
  signal?: AbortSignal,
): Promise<LastcallDay[]> {
  return parseCalendar(
    await apiRequest<unknown>(`/api/performances/lastcall/calendar${toQuery(params)}`, { signal }),
  )
}
```

- [ ] **Step 4: 테스트가 통과하는지 확인한다**

```bash
cd /c/fin/frontend && npx vitest run src/api/lastcall.test.ts && npx tsc -b
```

기대: 8개 테스트 PASS, 타입 오류 0.

`toQuery`는 `undefined`·`null`·빈 문자열 키를 건너뛴다(`client.ts:78`). 그래서 `to`를 생략하면 쿼리에서도 빠지고, 객체를 조건부로 조립할 필요가 없다. 두 번째 테스트가 이 동작에 의존한다.

- [ ] **Step 5: 커밋**

```bash
cd /c/fin && git add frontend/src/api/lastcall.ts frontend/src/api/lastcall.test.ts && git commit -F - <<'EOF'
feat(market): 임박 공연 API 클라이언트를 추가한다

loadLastcall·loadLastcallCalendar. 응답을 런타임 검증하는 것은 src/api/의 기존 규칙이다
(recentListings.ts) — 서버가 계약을 어겼을 때 화면이 undefined로 깨지는 대신
INVALID_RESPONSE로 실패한다.

검증에 두 조항을 담았다. hasNext가 참인데 nextCursor가 없으면 실패다 — 더보기를 눌러도
같은 페이지가 다시 오므로 목록이 영원히 늘지 않는다. 같은 sessionId가 두 번 오면 실패다 —
회차가 키인 목록에서 중복은 커서 경계가 깨졌다는 뜻이다.

lowestNormalPrice의 null을 그대로 지킨다. 0이나 정가로 대체하면 NORMAL 매물이 없는 회차가
공짜이거나 정가인 것처럼 보인다(PERF-BROWSE-001).

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
```

---

## Task 6: 회차 카드

**Files:**
- Create: `frontend/src/features/market/LastcallSessionCard.tsx`
- Test: `frontend/src/features/market/LastcallSessionCard.test.tsx`

**Interfaces:**
- Consumes: `LastcallItem` from `../../api/lastcall` (Task 5). `TicketTear` from `./TicketTear` (기존). `PosterImage` from `../common/PosterImage` (기존). `won` from `../../data/mockData` (기존). `performanceTitle` from `./performanceTitle` (기존)
- Produces: `LastcallSessionCard({ item }: { item: LastcallItem })` — 기본 내보내기. Task 7이 목록과 배너에서 쓴다

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`frontend/src/features/market/LastcallSessionCard.test.tsx`

```tsx
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { LastcallItem } from '../../api/lastcall'
import LastcallSessionCard from './LastcallSessionCard'

const base: LastcallItem = {
  performanceId: 3228,
  sessionId: 8801,
  sessionStartsAt: '2026-10-07T14:00:00+09:00',
  title: '위켄드 (The Weeknd) [고양종합운동장]',
  genre: '대중음악',
  venueName: '고양종합운동장',
  posterUrl: 'https://example.com/p.jpg',
  listingCount: 3,
  dutchListingCount: 1,
  lowestNormalPrice: 97000,
}

const show = (item: LastcallItem) =>
  render(<MemoryRouter><LastcallSessionCard item={item} /></MemoryRouter>)

describe('LastcallSessionCard', () => {
  it('매물이 1건이어도 공연 상세로 보낸다 — 카드는 한 모양이다', () => {
    show({ ...base, listingCount: 1, dutchListingCount: 0 })
    expect(screen.getByRole('link')).toHaveAttribute('href', '/performances/3228')
  })

  it('매물이 여러 건이어도 같은 곳으로 보낸다', () => {
    show(base)
    expect(screen.getByRole('link')).toHaveAttribute('href', '/performances/3228')
  })

  it('최저가와 매물 건수를 싣는다', () => {
    show(base)
    expect(screen.getByText(/97,000원/)).toBeInTheDocument()
    expect(screen.getByText('매물 3건')).toBeInTheDocument()
  })

  it('NORMAL 매물이 없으면 가격 대신 가격 변동 중이라고 적는다', () => {
    show({ ...base, lowestNormalPrice: null, listingCount: 2, dutchListingCount: 2 })
    expect(screen.getByText('가격 변동 중')).toBeInTheDocument()
    expect(screen.queryByText(/원/)).not.toBeInTheDocument()
  })

  it('자동인하 매물이 있으면 배지를 단다', () => {
    show(base)
    expect(screen.getByText('자동인하')).toBeInTheDocument()
  })

  it('자동인하 매물이 없으면 배지가 없다', () => {
    show({ ...base, dutchListingCount: 0 })
    expect(screen.queryByText('자동인하')).not.toBeInTheDocument()
  })

  it('공연명 끝의 공연장 중복은 지운다', () => {
    show(base)
    expect(screen.getByRole('heading')).toHaveTextContent('위켄드 (The Weeknd)')
  })

  it('절취선을 남긴다 — 라스트콜은 티켓 카드 화면이다', () => {
    // 세로 절취선은 border가 아니라 repeating-linear-gradient 배경이다
    // (`TicketTear.tsx`의 DOTS_Y). border-dashed로 찾으면 안 잡힌다.
    const { container } = show(base)
    expect(container.querySelector('[class*="repeating-linear-gradient"]')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

```bash
cd /c/fin/frontend && npx vitest run src/features/market/LastcallSessionCard.test.tsx
```

기대: `Failed to resolve import "./LastcallSessionCard"`.

- [ ] **Step 3: 카드를 만든다**

`frontend/src/features/market/LastcallSessionCard.tsx`

```tsx
import { Link } from 'react-router'
import type { LastcallItem } from '../../api/lastcall'
import { won } from '../../data/mockData'
import PosterImage from '../common/PosterImage'
import { performanceTitle } from './performanceTitle'
import TicketTear from './TicketTear'

const sessionDateFormat = new Intl.DateTimeFormat('ko-KR', {
  month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit',
})

/**
 * 임박 공연 회차 카드. **몇 건이든 한 모양이고 항상 공연 상세로 보낸다.**
 *
 * <p>예전에는 매물이 1건이면 매물 상세로 가는 매물 카드, 여러 건이면 접힌 카드였다 — 한
 * 화면에 카드 두 모양이 섞여 있었다. 시안이 "구간 카드는 몇 장이든 한 디자인"이라고 정한
 * 것과 같은 결의 문제다. 매물 1건일 때 클릭이 한 번 늘어나는 것이 그 값이다.
 *
 * <p>`ApiListingCard`를 쓰지 않는 이유는 그것이 좌석·수량·`listingId`를 요구하고, 임박
 * 공연 응답이 그 필드를 싣지 않기 때문이다(`PERF-LAST-006` 절의 판단). 절취선과 타이포
 * 4층은 그대로 가져와 티켓 카드라는 성격을 유지한다.
 *
 * <p>가격은 `NORMAL` 최저가만 적는다. 더치 현재가는 조회 시각의 함수라 카드에 적을 수
 * 없고(`SRCH-FLT-003`), `NORMAL`이 없으면 적을 가격이 아예 없다 — 그 경우 `가격 변동 중`
 * 이라고 쓴다. 0원이나 정가로 대체하지 않는다(`PERF-BROWSE-001`).
 */
export default function LastcallSessionCard({ item }: { item: LastcallItem }) {
  // performanceTitle(title, venueName: string | null) — null을 그대로 받는다
  const title = performanceTitle(item.title, item.venueName)

  return (
    <Link
      to={`/performances/${item.performanceId}`}
      className="relative flex min-w-0 gap-3 rounded-md bg-surface p-3 transition-transform hover:-translate-y-0.5"
    >
      <PosterImage
        src={item.posterUrl}
        alt=""
        width={160}
        height={220}
        className="-my-3 -ml-3 w-20 shrink-0 self-stretch rounded-l-md object-cover"
      />
      <TicketTear />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1">
          {item.dutchListingCount > 0 && (
            <span className="rounded-pill bg-orange-soft px-2 py-0.5 text-xs font-semibold">자동인하</span>
          )}
          <span className="ml-auto text-xs text-ink-secondary">
            {sessionDateFormat.format(new Date(item.sessionStartsAt))}
          </span>
        </div>
        <h3 className="truncate text-[13px] font-medium text-ink-secondary">{title}</h3>
        <p className="truncate text-xs text-ink-secondary">{item.venueName}</p>
        <div className="mt-auto">
          {item.lowestNormalPrice === null ? (
            <p className="text-[19px] font-extrabold text-ink">가격 변동 중</p>
          ) : (
            <p className="text-[19px] font-extrabold text-ink">
              {won(item.lowestNormalPrice)}<span className="ml-1 text-[11.5px] font-medium text-ink-secondary">부터</span>
            </p>
          )}
          <p className="text-[11.5px] text-ink-secondary">매물 {item.listingCount}건</p>
        </div>
      </div>
    </Link>
  )
}
```

`relative`는 장식이 아니다. 이 카드에는 지금 `sr-only`가 없지만, 이 안에 `position: absolute` 요소를 나중에 넣을 때 가로 스크롤러를 빠져나가 문서 폭을 늘리는 결함이 재발한다(`frontend/CLAUDE.md`의 가로 스크롤러 규칙, 2026-09-22).

- [ ] **Step 4: 테스트가 통과하는지 확인한다**

```bash
cd /c/fin/frontend && npx vitest run src/features/market/LastcallSessionCard.test.tsx && npx tsc -b
```

기대: 8개 PASS, 타입 오류 0.

`TicketTear`가 `border-dashed`를 쓰지 않으면 Step 1의 마지막 테스트가 실패한다. 그때는 `TicketTear.tsx`를 열어 실제 클래스를 확인하고 단정문을 그 클래스로 바꾼다 — 카드를 고치지 않는다.

- [ ] **Step 5: 커밋**

```bash
cd /c/fin && git add frontend/src/features/market/LastcallSessionCard.tsx frontend/src/features/market/LastcallSessionCard.test.tsx && git commit -F - <<'EOF'
feat(market): 임박 공연 회차 카드를 한 모양으로 만든다

예전에는 매물이 1건이면 매물 상세로 가는 매물 카드, 여러 건이면 최저가·건수를 보여주고
공연 상세로 가는 접힌 카드였다 — 한 화면에 카드 두 모양이 섞여 있었다. 시안이 "구간
카드는 몇 장이든 한 디자인"이라고 정한 것과 같은 결의 문제다.

몇 건이든 한 모양이고 항상 공연 상세로 보낸다. 매물 1건일 때 클릭이 한 번 늘어나는 것이
카드가 한 모양인 값이다.

ApiListingCard를 재사용하지 않는 이유는 그것이 좌석·수량·listingId를 요구하고 임박 공연
응답이 그 필드를 싣지 않기 때문이다. 절취선과 타이포 4층은 그대로 가져와 티켓 카드라는
성격을 유지한다.

NORMAL 매물이 없는 회차는 "가격 변동 중"이라고 적는다. 더치 현재가는 조회 시각의 함수라
카드에 적을 수 없고(SRCH-FLT-003) 0원이나 정가로 대체하지 않는다(PERF-BROWSE-001).

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
```

---

## Task 7: 화면 교체 — 배너와 달력 페이지

**Files:**
- Modify: `frontend/src/features/market/ApiLastcallHero.tsx`
- Modify: `frontend/src/pages/LastcallPage.tsx`
- Modify: `frontend/CLAUDE.md`
- Test: `frontend/src/features/market/ApiLastcallHero.test.tsx` (신규), `frontend/src/pages/LastcallPage.api.test.tsx` (기존 수정)

**Interfaces:**
- Consumes: `loadLastcall`·`loadLastcallCalendar`·`LastcallItem`·`LastcallDay` (Task 5), `LastcallSessionCard` (Task 6)
- Produces: 없음 (마지막 태스크)

- [ ] **Step 1: 배너의 실패하는 테스트를 쓴다**

이 테스트가 이 계획 전체의 이유다 — 오늘 공연이 배너에 들어와야 한다.

`frontend/src/features/market/ApiLastcallHero.test.tsx`

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as lastcall from '../../api/lastcall'
import ApiLastcallHero from './ApiLastcallHero'

const item = (sessionId: number, performanceId: number, startsAt: string, title: string) => ({
  performanceId, sessionId, sessionStartsAt: startsAt, title, genre: '연극',
  venueName: '소극장', posterUrl: null, listingCount: 1, dutchListingCount: 0, lowestNormalPrice: 30000,
})

afterEach(() => vi.restoreAllMocks())

describe('임박 공연 배너', () => {
  it('상한 없이 오늘부터 조회한다 — to를 보내면 오늘 공연이 없는 날 배너가 빈다', async () => {
    const spy = vi.spyOn(lastcall, 'loadLastcall')
      .mockResolvedValue({ items: [], nextCursor: null, hasNext: false })
    render(<MemoryRouter><ApiLastcallHero /></MemoryRouter>)
    await waitFor(() => expect(spy).toHaveBeenCalled())
    const params = spy.mock.calls[0]![0]
    expect(params.to).toBeUndefined()
    expect(params.from).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('오늘 회차가 있으면 배너 첫 장이 오늘이다', async () => {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date())
    vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue({
      items: [
        item(1, 101, `${today}T14:00:00+09:00`, '오늘 공연'),
        item(2, 102, '2026-12-31T19:00:00+09:00', '먼 공연'),
      ],
      nextCursor: null,
      hasNext: false,
    })
    render(<MemoryRouter><ApiLastcallHero /></MemoryRouter>)
    expect(await screen.findByText('오늘 공연')).toBeInTheDocument()
    expect(screen.getByText('오늘')).toBeInTheDocument()
  })

  it('같은 공연의 다른 회차는 한 장으로 접고 다섯 공연까지 그린다', async () => {
    vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue({
      items: [
        item(1, 101, '2026-10-05T14:00:00+09:00', '공연 A'),
        item(2, 101, '2026-10-05T19:00:00+09:00', '공연 A'),
        item(3, 102, '2026-10-06T14:00:00+09:00', '공연 B'),
      ],
      nextCursor: null,
      hasNext: false,
    })
    render(<MemoryRouter><ApiLastcallHero /></MemoryRouter>)
    await screen.findByText('공연 A')
    expect(screen.getAllByText('공연 A')).toHaveLength(1)
    expect(screen.getByText('공연 B')).toBeInTheDocument()
  })

  it('공연 다섯 장을 채우려고 여유를 두고 받는다', async () => {
    const spy = vi.spyOn(lastcall, 'loadLastcall')
      .mockResolvedValue({ items: [], nextCursor: null, hasNext: false })
    render(<MemoryRouter><ApiLastcallHero /></MemoryRouter>)
    await waitFor(() => expect(spy).toHaveBeenCalled())
    expect(spy.mock.calls[0]![0].limit).toBe(8)
  })
})
```

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

```bash
cd /c/fin/frontend && npx vitest run src/features/market/ApiLastcallHero.test.tsx
```

기대: `loadLastcall`을 부르지 않아 실패. 지금은 `useListingSearch`를 쓴다.

- [ ] **Step 3: 배너를 고친다**

`ApiLastcallHero.tsx`에서 `useListingSearch` import를 `loadLastcall`로 바꾸고, 데이터 로딩과 그룹핑을 다음으로 교체한다. `ddayLabel`·`dateLabel`·`kstDate`·`PopularHero` 사용은 그대로 둔다.

```tsx
import { useEffect, useMemo, useState } from 'react'
import { loadLastcall, type LastcallItem } from '../../api/lastcall'
```

컴포넌트 본문의 `useListingSearch` 호출을 이것으로 바꾼다.

```tsx
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
  const [rows, setRows] = useState<LastcallItem[] | null>(null)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    // `to`를 주지 않는다(PERF-LAST-003). 오늘 공연이 없는 날 상한을 오늘로 주면 배너가 빈다.
    // limit 8은 공연 다섯 장을 채우기 위한 여유다 — 서버 행이 공연×회차라 같은 공연의 다른
    // 회차가 연달아 올 수 있다. 2026-09-22 실측 비율(9월 1.30, 10월 1.02)로는 8행이면 덮는다.
    loadLastcall({ from: today, limit: 8 }, controller.signal)
      .then((page) => setRows(page.items))
      .catch((cause: Error) => { if (!controller.signal.aborted) setError(cause) })
    return () => controller.abort()
  }, [today])
```

그룹핑은 서버가 이미 회차 단위로 접어 주므로 공연 단위로만 한 번 줄인다.

```tsx
  const items = useMemo(() => {
    if (!rows) return []
    const grouped = new Map<number, PopularHeroItem>()
    for (const row of rows) {
      if (grouped.has(row.performanceId)) continue
      grouped.set(row.performanceId, {
        id: row.performanceId,
        title: performanceTitle(row.title, row.venueName ?? ''),
        venueName: row.venueName ?? '',
        posterUrl: row.posterUrl,
        periodLabel: dateLabel.format(new Date(row.sessionStartsAt)),
        ddayLabel: ddayLabel(row.sessionStartsAt, today),
        // PopularHeroItem의 필드명은 lowestUnitPrice지만 우리가 넣는 값은 NORMAL 최저가다.
        // 더치 현재가를 넣지 않는다(PERF-LAST-006) — 배너에 적히는 값이 새로고침마다
        // 바뀌면 안 된다. NORMAL이 없는 공연은 가격 줄이 비는 것이 맞다.
        lowestUnitPrice: row.lowestNormalPrice ?? undefined,
      })
    }
    return [...grouped.values()].slice(0, 5)
  }, [rows, today])
```

첫 등장만 담으면 되는 이유는 서버가 이미 회차시각 오름차순이라, 한 공연의 첫 등장이 그 공연의 가장 가까운 회차라는 것이다. 예전 코드가 `Math.min`으로 최저가를 접고 `startsAt`을 비교한 것은 응답이 가격순이어서 필요했던 일이다.

`search.loading`·`search.items`를 참조하는 자리는 `rows === null`·`items`로 바꾼다. `error`가 있으면 기존 오류 표시 경로를 쓴다.

- [ ] **Step 4: 배너 테스트가 통과하는지 확인한다**

```bash
cd /c/fin/frontend && npx vitest run src/features/market/ApiLastcallHero.test.tsx && npx tsc -b
```

기대: 4개 PASS.

- [ ] **Step 5: 달력 페이지의 실패하는 테스트를 쓴다**

`frontend/src/pages/LastcallPage.api.test.tsx`를 연다. `useListingSearch`를 목으로 세우던 부분을 두 새 API로 바꾸고 다음 세 테스트를 추가한다.

```tsx
  it('달력 칸 숫자는 달력 API가 준 값이고 목록 API를 부르지 않는다', async () => {
    const calendar = vi.spyOn(lastcall, 'loadLastcallCalendar')
      .mockResolvedValue([{ date: '2026-10-07', performanceCount: 12 }])
    const list = vi.spyOn(lastcall, 'loadLastcall')
      .mockResolvedValue({ items: [], nextCursor: null, hasNext: false })
    render(<MemoryRouter initialEntries={['/lastcall?view=calendar']}><LastcallPage /></MemoryRouter>)
    await waitFor(() => expect(calendar).toHaveBeenCalled())
    const params = calendar.mock.calls[0]![0]
    expect(params.from).toMatch(/^\d{4}-\d{2}-01$/)
    expect(params.to).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(await screen.findByText('12')).toBeInTheDocument()
    expect(list).not.toHaveBeenCalled()
  })

  it('날짜를 고르면 그 하루만 목록으로 조회한다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar')
      .mockResolvedValue([{ date: '2026-10-07', performanceCount: 1 }])
    const list = vi.spyOn(lastcall, 'loadLastcall')
      .mockResolvedValue({ items: [], nextCursor: null, hasNext: false })
    render(<MemoryRouter initialEntries={['/lastcall?date=2026-10-07']}><LastcallPage /></MemoryRouter>)
    await waitFor(() => expect(list).toHaveBeenCalled())
    expect(list.mock.calls[0]![0]).toMatchObject({ from: '2026-10-07', to: '2026-10-07' })
  })

  it('하루가 한 페이지를 넘으면 더보기로 다음 페이지를 붙인다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([])
    const first = { items: [row(1, '2026-10-07T14:00:00+09:00', '첫 회차')], nextCursor: 'c1', hasNext: true }
    const second = { items: [row(2, '2026-10-07T19:00:00+09:00', '다음 회차')], nextCursor: null, hasNext: false }
    const list = vi.spyOn(lastcall, 'loadLastcall')
      .mockResolvedValueOnce(first).mockResolvedValueOnce(second)
    render(<MemoryRouter initialEntries={['/lastcall?date=2026-10-07']}><LastcallPage /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: '더보기' }))
    expect(await screen.findByText('다음 회차')).toBeInTheDocument()
    expect(screen.getByText('첫 회차')).toBeInTheDocument()
    expect(list.mock.calls[1]![0]).toMatchObject({ from: '2026-10-07', to: '2026-10-07', cursor: 'c1' })
  })
```

`row`는 Task 6 테스트의 `item` 헬퍼와 같은 모양으로 이 파일 안에 만든다(값을 복사한다 — 태스크를 순서대로 읽지 않는 사람이 있다).

```tsx
const row = (sessionId: number, startsAt: string, title: string) => ({
  performanceId: 100 + sessionId, sessionId, sessionStartsAt: startsAt, title, genre: '연극',
  venueName: '소극장', posterUrl: null, listingCount: 1, dutchListingCount: 0, lowestNormalPrice: 30000,
})
```

- [ ] **Step 6: 테스트가 실패하는지 확인한다**

```bash
cd /c/fin/frontend && npx vitest run src/pages/LastcallPage.api.test.tsx
```

기대: 새 테스트 3개 실패.

- [ ] **Step 7: 달력 페이지를 고친다**

`LastcallPage.tsx`에서 다음을 바꾼다.

**먼저 이름 충돌을 정리한다.** 이 파일은 16행에 자기 `type LastcallItem`을 이미 갖고 있고, 목업 경로와 그룹핑 헬퍼 다섯 개(`groupByTime`·`groupBySession`·`TimeSlot`·`summarizePerformances`·`byDate`)가 그 타입을 쓴다. 새 API 타입과 이름이 같으므로 **지역 타입을 `MockLastcallItem`으로 바꾸고** 그 헬퍼들의 시그니처도 함께 바꾼다. 새 API 타입은 `LastcallItem`으로 import한다.

그리고 세 헬퍼의 운명이 다르다.

| 기존 | 어떻게 되나 |
|---|---|
| `byDate` (items를 날짜로 묶음) | **실데이터 경로에서 지운다.** 목록이 이제 하루만 오므로 월 전체를 날짜로 묶을 수 없다. 목업 경로에서는 남는다 |
| `summarizePerformances` (달력 칸 요약) | **실데이터 경로에서 지운다.** 달력 칸 숫자는 달력 API가 준다. 목업 경로에서는 남는다 |
| `groupByTime` (시각 구간 묶기) | **남긴다.** 고른 하루 안에서 시각 구간으로 묶는 것은 화면 규칙이고 응답과 무관하다. 새 타입도 받도록 제네릭하게 고친다 |
| `groupBySession` (같은 공연·회차 접기) | **실데이터 경로에서 지운다.** 서버가 이미 회차 단위로 접어 준다. 목업 경로에서는 남는다 |
| `TimeSlot` | 실데이터는 `LastcallSessionCard`를 그리고 목업은 기존 `ApiListingCard` 경로를 쓰도록, 카드 렌더를 prop으로 받게 고친다 |

`groupByTime`을 두 타입에 쓰려면 회차 시각만 알면 되므로 제네릭으로 바꾼다.

```tsx
/** 같은 시각끼리 묶어 시간순으로 세운다. 시각을 읽는 방법만 호출부가 준다. */
function groupByTime<T>(items: T[], at: (item: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const key = at(item)
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
}
```

목업 경로는 `groupByTime(mockItems, (item) => item.startsAt.toISOString())`, 실데이터 경로는 `groupByTime(rows, (row) => row.sessionStartsAt)`로 부른다.

그 다음 데이터 로딩을 바꾼다.

1. `import { useListingSearch } from '../api/useListingSearch'`와 `ListingSearchItem` 타입 import를 지우고 `import { loadLastcall, loadLastcallCalendar, type LastcallDay, type LastcallItem } from '../api/lastcall'`로 바꾼다
2. `import LastcallSessionCard from '../features/market/LastcallSessionCard'`를 더한다. `ApiListingCard` import는 **남긴다** — 목업 경로가 계속 쓴다
3. 194행의 `useListingSearch({ dateFrom: range.from, dateTo: range.to, limit: 100 })`를 지운다
4. 달력 상태와 목록 상태를 나눈다

```tsx
  const [days, setDays] = useState<LastcallDay[]>([])
  const [rows, setRows] = useState<LastcallItem[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  // 달력은 보고 있는 달 전체, 목록은 고른 하루다. 한 응답에 한 달을 담을 수 없어서
  // 가른 것이다 — 2026-09-22 실측으로 10월은 공연×회차 1,303행, 하루 최대 124행이다.
  useEffect(() => {
    if (!USE_REAL_API) return
    const controller = new AbortController()
    loadLastcallCalendar({ from: range.from, to: range.to }, controller.signal)
      .then(setDays)
      .catch((cause: Error) => { if (!controller.signal.aborted) setError(cause) })
    return () => controller.abort()
  }, [range.from, range.to])

  useEffect(() => {
    if (!USE_REAL_API || !selectedDate) return
    const controller = new AbortController()
    setLoading(true)
    loadLastcall({ from: selectedDate, to: selectedDate }, controller.signal)
      .then((page) => { setRows(page.items); setCursor(page.nextCursor) })
      .catch((cause: Error) => { if (!controller.signal.aborted) setError(cause) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [selectedDate])

  const loadMore = () => {
    if (!cursor || !selectedDate) return
    setLoading(true)
    loadLastcall({ from: selectedDate, to: selectedDate, cursor })
      .then((page) => { setRows((current) => [...current, ...page.items]); setCursor(page.nextCursor) })
      .catch(setError)
      .finally(() => setLoading(false))
  }
```

5. 달력 칸 숫자를 `days`에서 읽는다. 지금은 287행에서 `byDate.get(key)`로 세고 있다 — 실데이터 경로에서는 `countByDate.get(key)`를 쓴다.

```tsx
  const countByDate = useMemo(
    () => new Map(days.map((day) => [day.date, day.performanceCount])),
    [days],
  )
```

298~299행의 `count`를 이 맵에서 읽는다. 칸의 `aria-label`이 `임박 공연 ${count}개`라 값이 바뀌면 읽어주는 문구도 함께 맞는다.

**`summaryLabel`은 실데이터 경로에서 빈 문자열이다.** 지금은 `summarizePerformances`가 그 날짜 공연 제목을 요약해 `aria-label`에 넣는데, 달력 API는 제목을 주지 않는다(줄 이유도 없다 — 칸에는 건수만 싣는다). 실데이터 경로의 `aria-label`은 `${month + 1}월 ${day}일, 임박 공연 ${count}개`까지만 읽는다.

6. `selectedCount`를 `rows.length`로 바꾼다. 지금은 `selectedGroups`의 `groupBySession(group).length` 합인데, 서버가 이미 회차 단위라 행 수가 곧 카드 수다. 이 값이 `PERF-LAST-007`이 요구하는 "달력 숫자 == 목록 행 수"의 화면 쪽 절반이다
7. `TimeSlot`이 실데이터에서는 `LastcallSessionCard`를 그리게 한다. 280행의 리스트 보기 분기와 324행의 달력 보기 분기 둘 다 카드를 그리므로 두 곳을 바꾼다
8. `cursor !== null`이면 목록 끝에 더보기 버튼을 그린다. 317행의 `sticky` 제목 아래, 카드 목록 다음이다

```tsx
        {cursor !== null && (
          <Button variant="secondary" onClick={loadMore} disabled={loading}>더보기</Button>
        )}
```

9. 목업 모드 경로(`USE_REAL_API`가 거짓일 때 `tickets`·`lastcallExtraTickets`를 쓰는 분기)는 그대로 둔다. 목업에는 회차 축이 없어 새 응답 형태를 지어낼 근거가 없다

고른 날짜는 `selectedDate`다 — 상태가 아니라 180행에서 쿼리 파라미터(`date`)로 파생되고 `setSelectedDate`가 쿼리를 갱신한다. 그래서 위 `useEffect`의 의존성에 `selectedDate`를 넣으면 날짜를 누를 때마다 다시 조회된다. 달력 조회는 `range.from`·`range.to`에 의존하므로 달을 넘길 때만 다시 돈다.

- [ ] **Step 8: 테스트가 통과하는지 확인한다**

```bash
cd /c/fin/frontend && npx vitest run src/pages/LastcallPage.api.test.tsx src/pages/LastcallPage.test.tsx && npx tsc -b
```

기대: 새 3개와 기존 테스트 전부 PASS. 목업 테스트(`LastcallPage.test.tsx`)는 건드리지 않았으므로 그대로 통과해야 한다.

- [ ] **Step 9: 프론트 지침을 고친다**

`frontend/CLAUDE.md`의 "임박 공연 달력은 밀도만 말한다" 절에 두 곳을 고친다.

절 시작 부분에 한 문단을 넣는다.

```markdown
**데이터는 전용 엔드포인트에서 온다.** 달력 칸은 `GET /api/performances/lastcall/calendar`, 고른 날짜 목록은 `GET /api/performances/lastcall`이다(`PERF-LAST-001~007`). **매물 검색(`/api/search/listings`)을 빌려 쓰지 않는다** — 그 검색은 낮은가격순 정렬만 허용해서, 예전에 이 화면이 `limit=100`으로 한 번 불러 "임박한 100건"이 아니라 "제일 싼 100건"을 보여줬다. 2026-09-22 실측으로 10월 매물 1,303건 중 100건만 나왔고 97,000원 매물은 가격순 899번째라 어느 달을 골라도 보이지 않았다.
```

그리고 기존 문장을 고친다.

```markdown
**접힌 카드는 `최저가 부터`와 `매물 N건`을 보여주고 공연 상세로 보낸다.**
```

를 이것으로 바꾼다.

```markdown
**회차 카드는 몇 건이든 한 모양이고 항상 공연 상세로 보낸다**(`LastcallSessionCard`). 예전에는 매물이 1건이면 매물 상세로 가는 매물 카드, 여러 건이면 접힌 카드로 갈라져 한 화면에 카드 두 모양이 섞여 있었다. 매물 1건일 때 클릭이 한 번 늘어나는 것이 카드가 한 모양인 값이다. `ApiListingCard`를 재사용할 수 없는 이유는 그것이 좌석·수량·`listingId`를 요구하고 임박 공연 응답이 그 필드를 싣지 않기 때문이다.
```

- [ ] **Step 10: 전체 검증**

```bash
cd /c/fin/frontend && npx tsc -b && npm run lint && npx vitest run
```

기대: 타입 오류 0, lint error 0(기존 warning만), 테스트 전부 PASS.

```bash
cd /c/fin/backend && ./gradlew cleanTest test
```

기대: 전부 PASS.

```bash
cd /c/fin && python3 backend/tools/api-diff.py
```

기대: "명세 없음" 0, "문서에만 있음" 0.

- [ ] **Step 11: 배포본에서 회귀 기준을 확인한다**

스펙 §10.2의 기준이다. 머지·배포 후에 확인한다.

```bash
curl -s 'https://j15b105.p.ssafy.io:8443/api/performances/lastcall?from=2026-10-01&to=2026-10-31&limit=100' | head -c 400
```

기대: 첫 항목의 `sessionStartsAt`이 10월 초이고 가격순이 아니다. 커서를 따라가면 `performanceId` 3228(위켄드)이 나온다.

```bash
curl -s "https://j15b105.p.ssafy.io:8443/api/performances/lastcall?from=$(date -d '+9 hours' +%Y-%m-%d)&limit=8"
```

기대: 첫 항목이 오늘 또는 그 이후 가장 이른 회차다.

- [ ] **Step 12: 커밋**

```bash
cd /c/fin && git add frontend/ && git commit -F - <<'EOF'
fix(market): 임박 공연 화면을 전용 엔드포인트로 갈아끼운다

배너와 달력 페이지가 매물 검색을 limit=100으로 빌려 쓰던 것을 끊는다. 그 검색은
낮은가격순 정렬만 허용해서 "임박한 100건"이 아니라 "제일 싼 100건"을 가져왔다.

실측 피해(2026-09-22 개발 환경):
  9월   매물 287건 중 100건만 노출, 100번째 가격 60,000원
  10월  매물 1,303건 중 100건만 노출, 100번째 가격 39,000원
  위켄드 97,000원 매물은 10월 가격순 899번째라 어느 달을 골라도 안 나왔다
  배너  오늘 공연 매물이 40,000~42,000원인데 컷이 37,000원이라 오늘을 통째로 놓쳤다

배너는 to를 주지 않는다(PERF-LAST-003). 오늘 공연이 없는 날 상한을 오늘로 주면 배너가
영원히 빈다. limit 8은 공연 다섯 장을 채우기 위한 여유이고 근거는 공연×회차/공연 비율
측정값(9월 1.30, 10월 1.02)이다. 못 채우면 적게 그린다 — 2차 요청을 보내지 않는다.

배너의 최저가 접기·시작시각 비교 코드를 지웠다. 응답이 이미 회차시각 오름차순이라 한
공연의 첫 등장이 그 공연의 가장 가까운 회차다. 그 계산은 응답이 가격순이어서 필요했던
것이다.

달력 칸 숫자는 이제 달력 API가 준 값이다. 목록을 날짜로 묶어 세지 않는다 — 목록은 하루만
받으므로 월 전체를 셀 수 없다.

목업 모드 경로는 남긴다. 목업에는 회차 축이 없어 새 응답 형태를 지어낼 근거가 없다.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
```

---

## Self-Review

**스펙 커버리지**

| 스펙 절 | 담당 태스크 |
|---|---|
| §1 배경·실측 피해 | Task 1(요구사항 근거), Task 7(회귀 확인) |
| §2 범위 | 전체. "하지 않는 것"은 어느 태스크도 건드리지 않는다 |
| §3 계측 근거 | Task 1(`PERF-LAST-004`·`007`), Task 4(달력 분리) |
| §4 목록 계약 | Task 1(명세), Task 3(구현) |
| §4.1 싣지 않는 것 | Task 1(`PERF-LAST-006`), Task 3(Step 1 테스트), Task 5(타입) |
| §4.2 오류 | Task 1(명세), Task 3(Step 1 `rejectsBadParameters`) |
| §5 달력 계약 | Task 1(명세), Task 4(구현) |
| §6 술어 공유 | Task 2(`ListingSql`), Task 3(`rollupBySession`), Task 1(`PERF-LAST-005` 인수조건이 합 일치를 요구) |
| §7 백엔드 구조 | Task 2·3·4 |
| §8 프론트 구조 | Task 5·6·7 |
| §9 규범 문서 | Task 1(요구사항·API), Task 7 Step 9(`frontend/CLAUDE.md`) |
| §10 검증·테스트 | 각 태스크의 테스트 단계, Task 7 Step 10·11 |
| §11 위험 | 아래 |

**스펙 §11의 위험이 계획에 반영됐는지**

- 회차 단위 집계 쿼리 비용 — Task 3·4가 `EXISTS` 서브쿼리를 쓴다. 인덱스 확인은 Task 7 Step 11의 배포본 확인에서 응답 시간으로 드러난다. 느리면 그때 `listing(session_id, status)` 인덱스를 추가하고 ERD 인덱스 절을 함께 고친다 — 이 계획의 범위 밖이며 별 이슈로 올린다
- 배너 `limit:8` 가정 — Task 7 Step 1의 세 번째·네 번째 테스트가 접기와 8을 고정한다
- 달력 92일 상한 — Task 4 Step 1의 두 번째 테스트가 경계(2026-12-31 통과, 2027-01-01 실패)를 고정한다

**타입 일관성 확인**

- `SessionCursor(Instant startsAt, long id)` — Task 3이 `rows.getLast().startsAt()`·`sessionId()`로 만든다. 필드명이 `SessionRow.startsAt`·`sessionId`라 일치한다
- `SearchResponse.ListingRollup(long availableCount, Integer lowestNormalPrice, long dutchCount)` — Task 3이 `rollup.availableCount()`·`dutchCount()`·`lowestNormalPrice()`로 읽는다. 기존 레코드 정의와 일치한다
- `LastcallResponse.Item`의 필드 순서와 Task 3 서비스의 생성자 인자 순서가 같다: `performanceId, sessionId, sessionStartsAt, title, genre, venueName, posterUrl, listingCount, dutchListingCount, lowestNormalPrice`
- `LastcallResponse.Day(String date, long performanceCount)` — Task 4 저장소가 그 순서로 만들고, Task 5 프론트 타입 `LastcallDay`의 키가 같다
- `loadLastcall(params, signal)`의 `params` 키 `from`·`to`·`cursor`·`limit` — Task 7이 그 이름으로 넘기고 Task 5 테스트가 쿼리 문자열을 확인한다
- `LastcallSessionCard({ item })` — Task 6이 정의하고 Task 7이 `item={row}`로 쓴다. `row`는 `LastcallItem`이다

**계획을 쓰다 확인해서 고친 것**

처음에 "파일을 열어 확인한다"로 남겼던 세 군데를 실제로 읽고 사실로 바꿨다. 그 과정에서 틀린 것 셋이 나왔다.

- `toQuery`는 `undefined`·`null`·빈 문자열을 건너뛴다(`client.ts:78`). 조건부 조립이 필요 없다
- 세로 절취선은 `border-dashed`가 아니라 `repeating-linear-gradient` 배경이다(`TicketTear.tsx`의 `DOTS_Y`). Task 6의 단정문을 그 클래스로 고쳤다
- `performanceTitle(title, venueName: string | null)`은 `null`을 그대로 받는다. `?? ''`가 필요 없다
- **`LastcallPage.tsx`는 16행에 자기 `type LastcallItem`을 이미 갖고 있다.** 새 API 타입과 이름이 충돌하므로 Task 7이 지역 타입을 `MockLastcallItem`으로 개명한다. 헬퍼 다섯 개가 그 타입을 쓰므로 함께 움직인다
- `PerformanceCursorCodec`에 이미 `SessionCursor(Instant, long)`와 `encode`·`decodeSession`이 있고 정렬 키가 같다. 스펙의 `LastcallCursorCodec` 신설을 취소하고 스펙 §7을 고쳤다(커밋 전 수정)
- 구매 가능 술어가 `SearchRepository`의 package-private 상수라 공유가 불가능했다. `ListingSql`로 올리는 Task 2를 추가하고 스펙 §6·§7을 고쳤다

**남은 위험 — Task 7이 가장 크다**

Task 7은 `LastcallPage.tsx` 한 파일에서 타입 개명·헬퍼 다섯 개 수정·달력 계산 교체·카드 교체·더보기 추가를 한다. 이 파일은 한 줄이 300자를 넘는 곳이 있어(280행) 수정이 까다롭다. 실행자가 이 태스크를 반으로 쪼개고 싶으면 쪼개도 된다 — 다만 타입 개명과 헬퍼 수정은 한 커밋이어야 컴파일이 된다.

**플레이스홀더 검사**

`TBD`·`TODO`·"적절히"·"필요하면 처리"는 없다. 모든 코드 단계에 실제 코드가 있다. Task 4·7은 기존 파일 수정이라 전체 파일을 싣지 않고 바꿀 지점과 바꿀 내용을 적었다.
