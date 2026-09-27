# 마켓 홈을 가로 선반 구조로 — 설계

- 작성일: 2026-09-20
- 상태: 승인 대기
- 관련 이슈: S15P21B105-164(인기 공연 응답 확장, 이 설계가 흡수한다)

## 1. 배경

마켓 홈(`/`, `frontend/src/pages/MarketPage.tsx`)은 지금 두 덩어리다. 화면 하나를 통째로 먹는
라스트콜 히어로와, 그 아래 공연 카드 40장을 2~5열로 깐 그리드다. 실제 화면을 열어 보면 문제가
셋이다.

**한 화면에 한 가지밖에 안 들어온다.** 히어로가 `snap-y snap-mandatory`로 뷰포트를 다 쓰므로
자동인하 섹션은 스크롤을 두 번 내려야 나온다. 우리 서비스에만 있는 기능이 홈에서 가장 늦게
보인다.

**목록이 40장에서 끝난다.** `usePerformanceBrowse`의 `limit = 40`이 상한이고 더보기가 없다.
장르 칩은 `서양음악(클래식) 1168`처럼 카탈로그 전체 건수를 적는데 실제로 살 수 있는 공연은
그보다 훨씬 적어서, 숫자와 목록이 어긋난다.

**세로로 깔 물량이 없다.** 거래 가능한 공연은 백 단위고 장르 아홉 개 중 매물이 붙은 장르는
서너 개다. 세로 그리드는 이 물량에 맞지 않는다.

가로 선반으로 바꾸면 한 화면에 섹션 두세 개가 들어오고, 각 섹션은 맛보기 N건만 들고 나머지는
전용 화면으로 넘긴다.

## 2. 범위

**포함**

- 홈을 가로 선반 네 구획으로 재구성
- `GET /api/performances/popular` 확장 — `genre` 파라미터와 응답 필드 넷
- `GET /api/home/recent-listings` 신설
- 순위 전용 화면 `/ranking`
- 홈을 건드리는 김에 같이 고치는 기존 결함 셋(§8)

**제외**

- `PerformanceCard`의 `object-contain`을 `object-cover`로 바꾸는 것. 2026-09-19 커밋
  `b7cdb60`이 의도적으로 `contain`으로 바꿨고 `PopularHero.test.tsx:15`가 이를 못박았다.
  KOPIS 포스터는 위아래에 제목·날짜가 인쇄돼 있어 crop하면 잘린다. 실제로 잘리는 근거가
  나오기 전에는 되돌리지 않는다.
- 공연장 이름 괄호 중복(`숲세권 라이브 2호점 [독립문] (숲세권 라이브 2호점)`).
  `performanceTitle()`은 시설명과 홀 이름이 **완전히 같을 때만** 접는다. 규칙을 넓히면 멀쩡한
  시설명까지 잘린다. 별도 티켓.
- 앱 전체의 `라스트콜` 명칭 통일. 이미 S15P21B105-162·167이 열려 있다. 이 설계는 홈 배너
  제목만 `임박 공연`으로 둔다 — `/lastcall` 화면 이름과 같은 말을 쓴다(S15P21B105-197).

## 3. 화면 구성

위에서부터 네 구획이다.

| 구획 | 데이터 | 카드 |
|---|---|---|
| 임박 공연 | `GET /api/search/listings` (기존 `ApiLastcallHero`) | 기존 `PopularHero` 카드. 유지 |
| 많이 본 공연 | `GET /api/performances/popular` + 장르 탭 | 공연 카드 + 순위 번호 |
| 가격이 내려가는 티켓 | `GET /api/home/dutch-listings` (기존) | 큰 카드 1 + 작은 카드 N |
| 방금 올라온 매물 | `GET /api/home/recent-listings` (신설) | 매물 행 6개를 **2행 가로 스크롤**로 (3열) |

**방금 올라온 매물은 2행 가로 스크롤이다.** 참고 시안(티켓링크 `티켓 오픈`)이 쓰는 짜임이다.
매물 행은 가로로 길어 한 행이 화면 폭을 다 먹는데, 그게 다섯 개 쌓이면 홈의 마지막 구획 하나가
스크롤 절반을 가져간다. 두 행으로 접으면 같은 개수가 화면 하나에 들어온다. 열 방향으로 채워
(`grid-flow-col` + `grid-rows-2`) 최신순을 읽는 눈이 위→아래→오른쪽으로 가게 한다 — 행 방향으로
채우면 최신 둘이 좌우로 갈라진다. 항목 폭을 화면보다 좁게 잡아 다음 열이 잘려 보이게 하고,
그 잘린 조각이 "옆에 더 있다"를 말하므로 화살표나 점 표시를 달지 않는다. 개수가 6인 것은
3열로 떨어지는 수라서다 — 5면 마지막 열에 구멍이 난다.

순서의 근거는 "지금 사야 하는 것 → 지금 인기 있는 것 → 기다리면 싸지는 것 → 방금 올라온 것"
이다. 자동인하가 세 번째로 올라오면서 지금보다 한 화면 빨리 보인다.

**섹션 이름은 `많이 본 공연`이다.** `인기 순위`라는 새 이름을 만들지 않는다.
`features/search/SearchDiscovery.tsx:70`이 이미 그 이름으로 순위 번호까지 그리고 있고,
테스트 넷(`AppShell.test.tsx:180`, `ApiSearchPage.test.tsx:147`, `SearchPage.test.tsx:165·180`)이
그 문자열을 잡는다. 이름을 하나 더 만들면 같은 기능이 세 이름이 된다 —
`frontend/CLAUDE.md`가 기록한 사고와 같은 패턴이다.

**순위 번호의 뜻은 조회수다.** `viewCount`는 로그인 회원의 조회만 센 값이므로
(`PERF-VIEW-001`) 제목이 `많이 본 공연`인 것이 오히려 정확하다. 순위 변동 표시는 하지 않는다
(`docs/api/performance-catalog-api.md`가 이전 순위를 저장하지 않는다고 명시한다).

## 4. API 변경 ① `GET /api/performances/popular`

### 4.1 `genre` 파라미터

| 파라미터 | 타입 | 필수 | 검증 |
|---|---|---|---|
| `limit` | 정수 | N | 기본 5, 최대 20. 변경 없음 |
| `genre` | 문자열 | N | 값 검증 없음. 없으면 전체 |

`genre`를 빼면 지금 동작 그대로라 하위호환이 유지된다. 값 검증을 두지 않는 것은
`GET /api/performances`의 `genre`(`PerformanceController.java:89`)가 이미 그렇게 동작하기
때문이다. 같은 축을 두 엔드포인트가 다르게 검증하면 갈라진다. 모르는 장르는 빈 배열이고
404가 아니다 — 없는 기능이 아니라 결과가 없는 것이다.

**클라이언트 필터로 대신할 수 없다.** 상한이 20건이므로(`PerformanceViewService.MAX_LIMIT`)
전체 상위 20건 안에 그 장르가 한 건도 없으면 탭이 통째로 빈다. 검색의 장르 필터가 같은 이유로
서버로 내려간 선례가 있다(`docs/api/search-api.md` §7).

### 4.2 응답 필드 넷 추가

지금 응답은 순위 카드를 그릴 수 없다. `PerformanceCard`가 요구하는 값 중 셋이 없고, 하나는
쓰면 규칙 위반이다.

| 필드 | 지금 | 조치 |
|---|---|---|
| `listingCount` | 있음 | `availableListingCount`에 대응. 그대로 |
| `startsOn` · `endsOn` | **없음** | 추가. 카드의 공연 기간 줄. S15P21B105-164가 요구한 것 |
| `dutchListingCount` | **없음** | 추가. 카드의 자동인하 배지 |
| `lowestNormalPrice` | **없음** | 추가. `PERF-BROWSE-001`대로 NORMAL 매물이 없으면 `null` |
| `lowestUnitPrice` | 있음 | **카드에 쓰지 않는다.** 하위호환을 위해 필드는 남긴다 |

`lowestUnitPrice`를 카드에 쓰면 안 되는 이유는 그 값이 더치 매물의 조회 시점 계산값을
포함하기 때문이다(`docs/api/performance-catalog-api.md`의 필드 설명). 공연 카드에 더치 금액을
적지 않는다는 `SRCH-FLT-003`에 걸리고, 새로고침마다 값이 바뀐다.

### 4.3 규범

`PERF-VIEW-005`를 신설한다. 정렬과 포함 규칙(`PERF-VIEW-002`)은 건드리지 않는다 — 바뀌는 것은
"무엇을 담는가"뿐이다. `AC-PERF-VIEW-002`에 장르 시나리오를 얹으면 한 행이 두 규칙을 지게
되므로 새 ID가 맞다.

응답 필드 추가에는 새 ID를 만들지 않는다. 노출값의 뜻은 이미 `PERF-BROWSE-001`이 정의했고,
여기서는 그 값을 다른 엔드포인트로도 내보낼 뿐이다. API 문서에만 적는다.

`performance-catalog-requirements.md`는 세 곳을 고친다 — §3 매니페스트 행, §7 한국어 요구사항
불릿, §9 `AC-PERF-VIEW-005` 인수조건 행. 같은 문서 §3 서두가 ID 하나당 셋을 요구한다. 루트
`CLAUDE.md`의 awk 검증기는 매니페스트와 AC만 대조하므로 §7을 빼먹어도 통과하지만 규약 위반이다.

### 4.4 구현

`PerformanceViewRepository.popular()`의 바깥 쿼리에는 **`WHERE` 절이 없다**(서브쿼리 두 개를
JOIN하고 바로 `ORDER BY`). `AND`를 덧붙일 자리가 없으므로 `WHERE`를 새로 만들고, `JdbcClient`
명명 파라미터라 조건부 필터는 SQL 문자열 분기가 된다. 한 줄 변경이 아니다.

`POPULAR_QUERY_PARAMETERS`(`PerformanceController.java:66`)에 `"genre"`를 넣지 않으면 지금은
모르는 파라미터가 400이다.

## 5. API 변경 ② `GET /api/home/recent-listings` 신설

### 5.1 왜 새 엔드포인트인가

최신순 공개 피드를 주는 엔드포인트가 없다. `GET /api/listings/mine`은 판매자 본인 것만 보고,
`GET /api/search/listings`는 `sort`가 `PRICE_ASC` 하나로 동결돼 있으며
(`docs/requirements/search-requirements.md`), `search-api.md` §7이 검색에 홈 전용 파라미터를
추가하지 말라고 명시한다. 규약상 전용 엔드포인트가 유일한 길이다.

### 5.2 계약

`GET /api/home/dutch-listings`를 그대로 따른다. 공개 읽기, `Cache-Control: no-store`,
`limit` 기본 5 · 범위 1~12, `cursor`·`sort`·필터 없음.

적격 조건:

- `listing.status = 'AVAILABLE'`
- `listing.deleted_at IS NULL`, `listing.permanently_deleted_at IS NULL`
- `performance_session.starts_at > :pricedAt`
- **`listing.type = 'DUTCH'`이면 `listing_dutch.started_at <= :pricedAt`**

정렬은 `listing.created_at DESC, listing.id DESC`.

**마지막 조건이 이 설계에서 가장 놓치기 쉬운 곳이다.** 일반 매물과 더치 매물을 함께 담으면서
`created_at DESC`로 정렬하면 방금 등록된 **예약 시작 더치 매물이 맨 앞에 온다**. `ListingPricing.unitPriceAt`은
`elapsedMinutes <= 0`(하락이 아직 시작하지 않음)이면 시작가를 그대로 돌려주므로 값 자체가
틀리지는 않는다 — 문제는 카드가 **아직 내려가지 않은 가격을 "내려가는 중"으로 보여주고**,
도래하지 않은 하락 일정의 `nextDropAt`으로 카운트다운을 세게 된다는 것이다.
`HomeDutchRepository.java:60`이 이미 `d.started_at <= :now AND s.starts_at > :now`를 걸고
있으므로 같은 술어를 복사한다.

**일반 매물과 더치 매물을 함께 담는다.** 나누면 "방금 올라온 것"이 반쪽이 된다. 응답의 `type`
으로 카드가 자동인하 배지를 붙인다.

응답은 dutch 피드와 같은 항목 스키마에 `dutch` 객체를 선택적으로 만들고 `createdAt`을 더한
것이다. 카드가 `4분 전`을 그리려면 `createdAt`이 필요하다. 루트에 `pricedAt`.

### 5.3 규범

`LIST-HOME-001` 한 개와 `AC-LIST-HOME-001` 한 행, 그리고 `listing-requirements.md`의 한국어
요구사항 본문.

**`LIST-HOME-001` 문장은 선별과 정렬만 규정한다.** 가격 계산·`pricedAt`·`discountRate`는
`LIST-DUTCH-001` · `LIST-DUTCH-008` · `LIST-PRICE-005`를 인용만 한다. `pricedAt` 규범을 여기에
다시 쓰면 같은 규칙이 두 곳에 있게 되고, 루트 `CLAUDE.md`가 그것을 금지한다.

기존 `LIST-*` 그룹은 전부 주제축이다(`REG SEAT PRICE DUTCH STATE DELIV OCR`). `LIST-HOME`은
화면축이라 결이 다르므로, `LIST-HOME-001` 본문에서 `LIST-DUTCH-008`을 명시적으로 상호
참조해 "홈 피드"라는 개념이 두 그룹에 갈린 상태를 문서가 스스로 설명하게 한다.

### 5.4 구현 주의

- **중복 키를 400으로 막아야 한다.** `requireOnly`는 `?limit=1&limit=2`를 통과시킨다.
  `HomeDutchController.java:42`가 `values.length != 1`을 검사하고
  `docs/api/listing-api.md:866`이 그것을 계약으로 적어 두었다. 그 검사를 복사한다.
- **오류 계약은 `HomeDutchController`를 따른다.** `getPopular`는 `@RequestParam int limit`이라
  `limit=abc`가 400이 되는데, 이는 "값 부적합 422"(`escrow-order-requirements.md` §1.2)와
  어긋나는 기존 결함이다. 새 엔드포인트가 그것을 따라가면 안 된다.
- **`SecurityConfig.java:88`의 공개 경로 허용목록에 넣는다.** 안 넣으면 비로그인 401이다.
- ERD는 바꾸지 않는다. `ix_listing_recovery (status, deleted_at, created_at, id)`가 이 필터와
  정렬을 그대로 덮는다. 인덱스 표의 근거 ID에 `LIST-HOME-001`만 더한다.

## 6. 프론트 구조

### 6.1 새로 만드는 것

**`HomeShelf`** — 제목 줄(제목 + `전체보기`)과 트랙을 묶는 래퍼. **트랙은 새로 짜지 않고
`features/common/Carousel`을 `children`으로 감싼다.** 그 컴포넌트가 Embla로 드래그·스냅·끝
감지·데스크톱 화살표를 이미 준다.

**`/ranking` 페이지** — `HomeShelf`를 장르 수만큼 세로로 반복한다. 홈은 한 장르만 맛보기로
보여주고, `전체보기`가 여기로 온다.

### 6.2 만들지 않는 것

**`PerformanceShelf`를 확장하지 않는다.** 이름만 shelf이고 실제로는 세로 그리드이며
(`grid-cols-1 md:grid-cols-2 lg:grid-cols-3`), 최근 본 공연·찜 목록 두 화면 전용이다. 가로로
바꾸면 MY 화면 둘이 같이 바뀐다.

**매물 카드를 새로 만들지 않는다.** 이미 넷이다 — `TicketCard`(목업), `ApiListingCard`(검색·
챗봇·공연상세), `HomeDutchSection`의 카드, `my/ui`의 `DealCard`. 절취선도
`market/TicketTear.tsx`가 이미 부품이다. `ApiListingCard`에 변형을 하나 더 붙이는 쪽이 짧다.

### 6.3 순위 데이터와 빈 장르

`usePopularShelf(genre)`가 `GET /api/performances/popular`를 부른다. **폴백은 두지 않는다.**

- 5건 이상 → 순위 번호를 붙여 그린다
- 5건 미만 → **섹션을 그리지 않는다.** 다른 데이터로 조용히 갈아타지 않는다
- 오류 → `ErrorState`로 말한다. `SearchDiscovery.tsx:71`이 같은 데이터에서 같이 한다

폴백을 뺀 이유는 `features/home-dutch/README.md`가 "preview 데이터가 production 오류의
fallback으로 사용되는 경로는 없다"고 명시하기 때문이다. 데이터 출처와 섹션 제목이 탭마다 몰래
바뀌면 사용자는 순위가 왜 사라졌는지 알 수 없고, 로딩 중 제목이 한 번 튄다. 개발 DB에 조회가
쌓이지 않은 것은 시드 문제지 UI 문제가 아니다.

**개발 DB 현황:** `popular` 전체 3건, 조회수 2·1·1(2026-09-20 확인). 시연 전에
`performance_view` 시드를 넣지 않으면 이 섹션은 대부분의 장르에서 나오지 않는다. 시드는 이
설계의 범위가 아니지만 배포 전에 판단해야 한다.

### 6.4 AppShell

**홈의 스크롤은 `MarketPage`만의 문제가 아니다.** `AppShell.tsx:288`이
`const marketHome = pathname === '/'`로 홈을 하드코딩하고, `:305`가 바깥 껍데기에
`h-dvh overflow-hidden`을, `:322`가 `main`에 `overflow-hidden max-w-none p-0`을 건다. 페이지
안의 `overflow-y-auto`만 지우면 홈은 뷰포트 높이에 잘린 채 **스크롤이 아예 사라진다.**

그래서 세 분기를 같이 걷어낸다. 그러면 `main`의 `max-w-none p-0`이 사라지면서
`chromeByRoute`의 `/` 행이 주는 폭과 여백이 처음으로 실제 적용되므로, `MarketPage.tsx:60`의
자체 `mx-auto max-w-[1200px] px-4 pb-24`를 **반드시 함께 지운다**(`frontend/CLAUDE.md`:
"페이지 안에 `max-w-*`를 두지 않는다").

부수 효과로 `ScrollRestoration`이 홈에서도 동작한다. 지금은 스크롤이 window가 아니라 div에
있어서 `common/MOBILE_UI.md`가 요구하는 "목록 → 상세 → 뒤로 위치 복원"이 홈에서만 안 된다.

**`chromeByRoute`에 `/` 행이 두 개다** — `:47`(`...defaultChrome, hideFooter: true`)과
`:64`. `.find`가 첫 번째를 잡으므로 `:64`는 죽은 줄인데 주석은 거기 붙어 있다. 하나로 합친다.

**`/ranking` 행을 반드시 넣는다.** 표에 없으면 `defaultChrome`을 받고 거기엔 백바가 없어서
모바일에서 화면 밖으로 나갈 길이 없다. `/lastcall` 행의 주석이 정확히 같은 함정을 기록해 뒀다.
`backBar: { title: '많이 본 공연' }`으로 두고 페이지의 h1은 `sr-only`로 한다.

### 6.5 섹션 제목 타이포

`frontend/CLAUDE.md`는 섹션 제목을 `text-base font-extrabold`로 규정하는데 지금
`MarketPage.tsx:63`과 `PopularHero.tsx:182`는 `text-xl font-extrabold`다. 선반 제목 넷을
추가하면서 어느 쪽으로 정할지 결정하고, **같은 PR에서 코드나 문서 한쪽을 고친다**(루트
`CLAUDE.md`: "구현이 문서와 달라지면 같은 PR에서 문서를 고친다").

### 6.6 절취선과 트랙 간격

`frontend/CLAUDE.md`는 "노치 16px < 카드 간격 24px"을 규정하는데 `Carousel.tsx:43`의 트랙은
`gap-2`(8px)다. 절취선 카드를 가로 트랙에 넣으면 이웃한 노치가 붙어 모래시계처럼 보인다.
선반에 들어가는 카드에는 절취선을 넣지 않거나 트랙 간격을 24px로 올리거나, 구현 전에 하나를
고른다.

포스터는 `PosterImage`를 쓴다(`common/MOBILE_UI.md`). `PopularHero.tsx:16`은 자체 `Poster`로
이미 이탈해 있으므로 세 번째 방식을 만들지 않는다.

## 7. 상태

| 상태 | 무엇을 | 부품 |
|---|---|---|
| 로딩 | 카드 모양 스켈레톤 한 줄 | `common/Skeleton`의 `ListingListSkeleton` |
| 오류 | 섹션 자리에 오류 + `다시 시도` | `AsyncState`의 `ErrorState` + `Button` |
| 빈 목록 | 섹션을 그리지 않는다 | — |
| 비로그인 | 하트는 보이고 누르면 `/login` | `WishHeart` 기존 동작 |

네 구획은 각자 로드하고 각자 실패한다. 한 구획의 오류가 다른 구획을 죽이지 않는다.

홈에 "없음"을 네 번 적어 두면 서비스가 비어 보이므로 빈 구획은 통째로 숨긴다.

## 8. 같이 고치는 기존 결함

홈을 건드리는 김에 고칠 것 셋. 각각 독립적이라 별 커밋으로 낼 수 있다.

**① `AppShell`의 `marketHome` 하드코딩과 홈의 중첩 스크롤** (§6.4).

**② `WishHeart`의 스크림이 `sm:` 이상에서만 깔린다.** `WishHeart.tsx:31`이
`sm:bg-surface/85 sm:shadow-sm sm:backdrop-blur-[2px]`이고, 주석은 "모바일 가로 카드에서는 흰
배경 위라 스크림이 필요 없다"고 적혀 있다. 그 주석은 `b7cdb60` 이후 거짓이다 —
`PerformanceCard.tsx:32`는 이제 모든 폭에서 `flex-col`이고 포스터가 항상 맨 위 전폭이라
모바일에서 하트가 포스터 위에 맨몸으로 앉는다. 어두운 포스터에서 안 보인다.

근본 원인이 한 곳이므로 거기서 고치면 호출부의 hack 둘이 같이 없어진다 —
`MarketPage.tsx:87`과 `PerformanceShelf.tsx:43`의 `[&_h3]:pr-10` 계열, 그리고 같은 거짓 주석.
둘 다 가로 카드 시절의 유물이다.

**③ `--color-page`와 `--color-surface`의 대비.** `index.css`에서 `#f7f8f7`과 `#ffffff`라
차이가 거의 없어 카드 경계가 `border-line`으로만 보인다.

단, `bg-page`는 절취선 노치를 뚫린 것처럼 보이게 하는 색이다(`TicketTear.tsx:19`의
`NOTCH = 'absolute size-4 rounded-full bg-page'`, `PopularHero.tsx:25`). 카드가 `bg-page`가 아닌
배경 위에 놓이면 노치가 회색 점으로 드러난다. 선반 구획에 배경색을 주지 않는 것이 전제다.

## 9. 문서 영향

| 파일 | 무엇을 |
|---|---|
| `docs/requirements/performance-catalog-requirements.md` | `PERF-VIEW-005` — §3 매니페스트, §7 한국어 불릿, §9 AC 행 |
| `docs/requirements/listing-requirements.md` | `LIST-HOME-001` — 같은 셋 |
| `docs/api/performance-catalog-api.md` | `popular`에 `genre` 행, 응답 필드 넷, §9 역표 |
| `docs/api/listing-api.md` | `recent-listings` 절 신설, 목차, §1.3 공개 읽기 목록, "엔드포인트 9개" → 10, "동결된 38개 `LIST-*`" → 40(§6.1·§6.2 둘 다) |
| `docs/api/listing-api-review-table.md` | `recent-listings` 행 |
| `docs/conventions/rest-api-convention.md` | §2.1 공개 읽기 엔드포인트 표. 이 표에 없으면 인증 필요로 읽힌다 |
| `docs/erd/getit-erd.md` | 인덱스 표의 근거 ID에 `LIST-HOME-001` 추가 |
| `docs/README.md` | 요구사항 총계, 엔드포인트 총계, 문서별 ID 개수 |
| `frontend/CLAUDE.md` | 홈 구조, `/ranking` 라우트, 섹션 제목 타이포 결론 |

시퀀스 다이어그램은 건드리지 않는다. 둘 다 조회 전용이라 트랜잭션 경계가 없다.

**이미 어긋나 있는 것** — 이번 변경 탓은 아니지만 표를 건드리면 같은 PR에서 걸린다.
`listing-api.md` §6.2 전수표에 `LIST-REG-008` 행이 없고,
`performance-catalog-api.md` §9 역표에 `PERF-VIEW-*`·`PERF-WISH-*` 행이 통째로 없다.

## 10. 검증과 테스트

루트 `CLAUDE.md`의 네 가지를 전부 돌린다 — 매니페스트 ID 대 AC 행 일치, 엔드포인트 경로 중복,
금지어, `python3 backend/tools/api-diff.py`. 마지막 것의 **"명세 없음"이 0**이어야 한다. 현재
기준은 일치 93 · 미구현 0 · 명세 없음 0이다. 문서를 먼저 올리면 "미구현 1"이 되는데 정상이다.

**백엔드**

- `PerformanceViewApiTest` — `genre`로 거른 결과, 모르는 장르는 빈 배열, `genre` 없으면 기존과
  동일, 새 응답 필드 넷. 기존 테스트는 깨지지 않는다(미지 파라미터 케이스가 쓰는 값은
  `window`다)
- `recent-listings` API 테스트 신규 — 정렬, `limit` 경계와 422, 중복 키 400, 공개 읽기,
  숨김·삭제·지난 회차 제외, **미시작 더치 제외**

**프론트**

- `MarketPage.test.tsx` — `지금 거래 가능한 공연`으로 region을 잡는 헬퍼(`:25`)에 열 개
  테스트가 매달려 있다. 섹션 이름과 구조가 바뀌므로 전면 개정
- `PopularHero.test.tsx` — 히어로를 유지하므로 통과해야 한다. 통과하지 않으면 배너를 건드린
  것이므로 되돌린다
- `AppShell.test.tsx` — `renderAt('/')`로 헤더·탭·FAB를 검증한다. `marketHome` 분기를 걷어낼 때
  회귀를 잡아 주는 안전망이므로 지우지 않는다
- `LastcallPage.test.tsx` — `/lastcall`이 `PopularHero`를 공유한다. 히어로를 손대면 같이 본다
- `HomeShelf`, `RankingPage`, `usePopularShelf`(5건 경계) 테스트 신규

CI는 모든 브랜치에서 프론트 빌드와 백엔드 `cleanTest test`를 병렬로 돌린다. 그래도 테스트
결과는 MR 본문에 직접 적는다.

## 11. 위험

**순위 섹션이 시연에서 안 보일 수 있다.** 개발 DB의 `popular`가 3건이므로 장르로 쪼개면
대부분의 탭이 5건 미만이 되어 섹션이 숨는다. 배포 전에 `performance_view` 시드를 넣을지
판단해야 한다.

**`recent-listings`의 더치 가격.** §5.2의 미시작 제외를 빠뜨리면 아직 하락이 시작하지 않은
매물이 "내려가는 중"으로 표시되고 도래하지 않은 하락 일정을 카운트다운하게 된다. 테스트로 고정한다.

**`AppShell` 변경의 파급.** `marketHome` 분기는 홈에만 걸리지만 그 분기를 지우면 `main`의
공통 여백·폭 규칙이 홈에 처음 적용된다. 홈 외의 화면은 영향이 없어야 하며 `AppShell.test.tsx`가
그것을 잡는다.
