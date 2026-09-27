# 마켓 홈 가로 선반 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 마켓 홈(`/`)을 가로 선반 네 구획으로 바꾸고, 그에 필요한 `popular` 확장과 `recent-listings` 신설을 더한다.

**Architecture:** 프론트는 기존 `Carousel`(Embla)을 감싸는 `HomeShelf` 래퍼 하나만 새로 만들고 카드는 기존 부품을 재사용한다. 백엔드는 `GET /api/performances/popular`에 `genre` 필터와 응답 필드 넷을 더하고, `GET /api/home/dutch-listings`를 본떠 `GET /api/home/recent-listings`를 신설한다. 홈의 스크롤을 정상화하려면 `AppShell`의 `pathname === '/'` 하드코딩을 먼저 걷어내야 하므로 그것이 첫 작업이다.

**Tech Stack:** Spring Boot / Java 21 / JdbcClient / Testcontainers(MySQL) · React 19 / Vite / Tailwind v4 / react-router / vitest + testing-library / embla-carousel-react

**Spec:** `docs/superpowers/specs/2026-09-20-home-shelf-design.md`

## Global Constraints

- 브랜드 이름은 화면 문구에 `KETIT`. `GETIT`은 패키지·설정·DB에만 남은 내부 이름이다.
- 요구사항 ID 하나당 세 곳 — `docs/requirements/*.md`의 §3 매니페스트 행, §7 한국어 요구사항 불릿, §9 `AC-<ID>` 인수조건 행. 루트 `CLAUDE.md`의 awk 검증기는 매니페스트와 AC만 대조하므로 §7을 빼도 통과한다. 그래도 규약 위반이다.
- 삭제한 요구사항 ID 번호는 재사용하지 않는다. 상태 어휘는 고정이며 확장 금지.
- HTTP 오류 규약(`escrow-order-requirements.md` §1.2): 스키마에 없는 필드 **400**, 값 부적합 **422**, 타인 소유 **403**, 없는 기능 **404**, 충돌 **409**.
- 표 셀 안의 `|`는 `\|`로 이스케이프한다.
- 커밋은 Conventional Commits, 설명은 한국어, 끝에 마침표를 붙이지 않는다. 타입은 `feat fix docs style refactor test chore perf merge revert` 열 개뿐. Jira 키는 커밋 메시지가 아니라 MR 제목에만 쓴다.
- 문서를 고친 뒤 루트 `CLAUDE.md`의 검증 네 가지를 전부 돌린다. `python3 backend/tools/api-diff.py`의 **"명세 없음"이 0**이어야 한다.
- 프론트 섹션 제목·본문 폭은 `AppShell.tsx`의 `chromeByRoute`가 정한다. **페이지 컴포넌트 안에 `max-w-*`를 두지 않는다.**
- 백엔드 테스트는 배포 서버에서 돈다. `backend/CLAUDE.md` §1의 rsync + docker 명령을 쓴다. 로컬에 Docker가 있으면 `./gradlew test`도 된다. 기준선은 724개 테스트 · 81개 클래스 · 실패 0.
- 프론트 테스트는 항상 목업 모드다(`src/test` setup). `npm run test`.

---

## 파일 구조

**백엔드 — 수정**

- `backend/src/main/java/com/getit/performance/PerformanceController.java` — `popular`에 `genre` 파라미터, 허용 파라미터 집합
- `backend/src/main/java/com/getit/performance/PerformanceViewService.java` — `popular(int, String, Instant)`
- `backend/src/main/java/com/getit/performance/PerformanceViewRepository.java` — `WHERE` 절 신설, 응답 필드 넷
- `backend/src/main/java/com/getit/performance/dto/PopularPerformanceResponse.java` — `Item` 레코드 확장
- `backend/src/main/java/com/getit/common/security/SecurityConfig.java` — 공개 경로 허용목록

**백엔드 — 신설**

- `backend/src/main/java/com/getit/listing/RecentListingController.java`
- `backend/src/main/java/com/getit/listing/RecentListingService.java`
- `backend/src/main/java/com/getit/listing/RecentListingRepository.java`
- `backend/src/main/java/com/getit/listing/dto/RecentListingResponse.java`
- `backend/src/test/java/com/getit/listing/RecentListingApiTest.java`

**프론트 — 수정**

- `frontend/src/AppShell/AppShell.tsx` — `marketHome` 분기 제거, `/` 중복 행 정리, `/ranking` 행 추가
- `frontend/src/features/market/WishHeart.tsx` — 스크림을 전 폭에
- `frontend/src/features/market/PerformanceShelf.tsx` · `frontend/src/pages/MarketPage.tsx` — 죽은 `pr-10` hack 제거
- `frontend/src/index.css` — `--color-page`
- `frontend/src/api/catalog.ts` — `popular` 응답 타입
- `frontend/src/App.tsx` — `/ranking` 라우트

**프론트 — 신설**

- `frontend/src/features/market/HomeShelf.tsx` (+ `.test.tsx`)
- `frontend/src/api/recentListings.ts` (+ `.test.ts`)
- `frontend/src/api/usePopularShelf.ts` (+ `.test.ts`)
- `frontend/src/features/market/PopularShelfSection.tsx`
- `frontend/src/features/market/RecentListingsSection.tsx`
- `frontend/src/pages/RankingPage.tsx` (+ `.test.tsx`)

---

### Task 1: AppShell의 홈 하드코딩을 걷어낸다

홈의 3중 중첩 스크롤은 `MarketPage`만의 문제가 아니다. `AppShell`이 `/`를 특수 취급해 껍데기에 `h-dvh overflow-hidden`을 걸고 있어서, 페이지 안의 `overflow-y-auto`만 지우면 홈은 잘린 채 스크롤이 사라진다. 이 작업은 화면 구조를 바꾸지 않고 스크롤 주체만 window로 되돌린다.

**Files:**
- Modify: `frontend/src/AppShell/AppShell.tsx:47`, `:64`, `:288`, `:305`, `:322`
- Modify: `frontend/src/pages/MarketPage.tsx:53-60`
- Test: `frontend/src/AppShell/AppShell.test.tsx`, `frontend/src/pages/MarketPage.test.tsx`

**Interfaces:**
- Consumes: 없음
- Produces: 홈이 window 스크롤을 쓰는 상태. Task 11이 이 위에 선반을 얹는다.

- [ ] **Step 1: 지금 상태를 고정하는 테스트를 쓴다**

`frontend/src/AppShell/AppShell.test.tsx`에 추가한다. 홈이 더 이상 뷰포트에 갇히지 않는다는 것을 클래스로 확인한다.

```tsx
it('홈도 다른 화면과 같은 스크롤 껍데기를 쓴다', () => {
  const { container } = renderAt('/')
  const shell = container.querySelector('div.flex.flex-col')
  expect(shell?.className).toContain('min-h-dvh')
  expect(shell?.className).not.toContain('h-dvh')
  expect(shell?.className).not.toContain('overflow-hidden')
})
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd frontend && npm run test -- AppShell.test.tsx`
Expected: FAIL — 지금 껍데기는 `h-dvh overflow-hidden`이다.

- [ ] **Step 3: `marketHome` 분기 세 곳을 지운다**

`AppShell.tsx:288`의 `const marketHome = pathname === '/'` 선언을 지우고, `:305`와 `:322`의 삼항을 다른 화면 쪽 값으로 고정한다.

```tsx
// :305 — 이전: `flex flex-col bg-page ${marketHome ? 'h-dvh overflow-hidden' : 'min-h-dvh'}`
<div className="flex flex-col bg-page min-h-dvh">

// :322 — 이전: `mx-auto w-full flex-1 ${marketHome ? 'min-h-0 max-w-none overflow-hidden p-0' : `${width} ...`}`
className={`mx-auto w-full flex-1 ${width} mb-[env(safe-area-inset-bottom)] px-4 pt-4 md:mb-0 md:px-6 md:pb-12 ${chrome.backBar ? 'md:pt-5' : 'md:pt-8'} ${chrome.padBottom}`}
```

- [ ] **Step 4: `chromeByRoute`의 `/` 중복 행을 합친다**

`:47`과 `:64`에 `/` 행이 둘 있고 `.find`가 첫 번째를 잡으므로 `:64`는 죽은 줄이다. 주석은 `:62-63`에 붙어 있으니 주석을 `:47`로 옮기고 `:64` 행을 지운다.

```tsx
// 홈은 탭 루트라 뒤로가 없다. 푸터는 하단 탭과 겹쳐 숨긴다.
{ path: '/', chrome: { ...defaultChrome, hideFooter: true } },
```

- [ ] **Step 5: `MarketPage`에서 자체 스크롤 컨테이너와 `max-w`를 지운다**

`MarketPage.tsx:53-60`의 중첩 껍데기 넷(`h-full min-h-0 overflow-hidden` · `snap-y snap-mandatory overflow-y-auto` · `h-full snap-start overflow-hidden` · `h-full overflow-y-auto`)과 `mx-auto w-full max-w-[1200px] px-4 pb-24 pt-6 md:px-6 md:pb-12 md:pt-8`을 전부 걷어내고 평범한 조각으로 만든다. 폭과 여백은 이제 `AppShell`의 `main`이 준다.

```tsx
return (
  <>
    <h1 className="sr-only">마켓</h1>
    {!USE_REAL_API && <LastcallHero tickets={tickets} />}
    {USE_REAL_API && <ApiLastcallHero />}
    <section id="listings-section" aria-labelledby="listings-heading" className="flex flex-col gap-4">
      {/* 기존 내용 그대로 */}
    </section>
    <div className="border-t border-line pt-6 md:pt-8">
      <HomeDutchSection ... />
    </div>
  </>
)
```

- [ ] **Step 6: 테스트를 돌린다**

Run: `cd frontend && npm run test -- AppShell.test.tsx MarketPage.test.tsx LastcallPage.test.tsx`
Expected: PASS. `MarketPage.test.tsx`가 구조를 이유로 깨지면 그 어설션만 고친다. 섹션 이름(`지금 거래 가능한 공연`)은 이 작업에서 바꾸지 않는다.

- [ ] **Step 7: 브라우저로 확인한다**

`npm run dev` 후 `/`에서 브라우저 스크롤바가 생기고, 공연 상세로 갔다 뒤로 왔을 때 스크롤 위치가 복원되는지 본다. 지금은 스크롤이 div에 있어 `ScrollRestoration`이 홈에서만 동작하지 않는다.

- [ ] **Step 8: 커밋**

```bash
git add frontend/src/AppShell/AppShell.tsx frontend/src/AppShell/AppShell.test.tsx frontend/src/pages/MarketPage.tsx
git commit -m "fix(frontend): 홈만 갇혀 있던 스크롤을 원래 자리로 되돌린다

AppShell이 pathname === '/'를 하드코딩해 껍데기에 h-dvh overflow-hidden을
걸고 있었다. 그래서 홈은 스크롤 주체가 window가 아니라 div였고,
ScrollRestoration이 홈에서만 동작하지 않았다(MOBILE_UI.md의 위치 복원 규약).
chromeByRoute의 중복된 '/' 행도 하나로 합친다 — .find가 첫 행을 잡아
두 번째는 죽은 줄이었는데 주석이 거기 붙어 있었다."
```

---

### Task 2: 하트가 밝은 포스터 위에서 보이게 한다

`WishHeart`의 스크림이 `sm:` 이상에만 깔려 있다. 주석은 "모바일 가로 카드에서는 흰 배경 위"라고 적혀 있는데, `b7cdb60` 이후 카드가 모든 폭에서 세로형이라 모바일에서 하트가 포스터 위에 맨몸으로 앉는다.

**Files:**
- Modify: `frontend/src/features/market/WishHeart.tsx:29-33`
- Modify: `frontend/src/pages/MarketPage.tsx:87`, `frontend/src/features/market/PerformanceShelf.tsx:43-47`
- Test: `frontend/src/features/market/WishHeart.test.tsx`

**Interfaces:**
- Consumes: 없음
- Produces: 전 폭에서 스크림이 깔린 `WishHeart`. Task 9·10의 카드가 이걸 쓴다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```tsx
it('모바일에서도 포스터 위에서 읽히도록 스크림을 깐다', () => {
  const { container } = render(
    <MemoryRouter><WishHeart performanceId={1} title="테스트 공연" signedIn wished={false} onToggle={() => {}} /></MemoryRouter>,
  )
  const wrapper = container.firstElementChild as HTMLElement
  expect(wrapper.className).toContain('bg-surface/85')
  expect(wrapper.className).not.toContain('sm:bg-surface/85')
})
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd frontend && npm run test -- WishHeart.test.tsx`
Expected: FAIL — 지금 클래스는 `sm:bg-surface/85`다.

- [ ] **Step 3: 스크림을 전 폭으로 올린다**

```tsx
/* 카드가 모든 폭에서 세로형이라 하트는 항상 포스터 위에 앉는다. 어두운 포스터와 밝은
   포스터 양쪽에서 읽히려면 스크림이 폭과 무관하게 필요하다. */
<div className="absolute right-2 top-2 rounded-pill bg-surface/85 shadow-sm backdrop-blur-[2px]">
```

- [ ] **Step 4: 죽은 hack 두 곳을 지운다**

`MarketPage.tsx:87`의 `[&_h3]:pr-10 [&_h3+p]:pr-10 sm:[&_h3]:pr-0 sm:[&_h3+p]:pr-0`과 `PerformanceShelf.tsx:43-47`의 같은 계열, 그리고 "모바일 카드는 가로형이라"로 시작하는 두 거짓 주석을 함께 지운다. 하트가 제목 위로 흐르던 것은 가로 카드 시절 문제다.

- [ ] **Step 5: 테스트를 돌린다**

Run: `cd frontend && npm run test -- WishHeart MarketPage PerformanceShelf ApiWishlistPage`
Expected: PASS

- [ ] **Step 6: 커밋**

```bash
git add frontend/src/features/market/WishHeart.tsx frontend/src/features/market/WishHeart.test.tsx frontend/src/features/market/PerformanceShelf.tsx frontend/src/pages/MarketPage.tsx
git commit -m "fix(frontend): 찜 하트가 밝은 포스터 위에서 보이지 않던 것을 고친다

스크림이 sm: 이상에만 깔려 있었다. 주석은 모바일이 가로 카드라 흰 배경 위라고
적혀 있었는데 b7cdb60 이후 카드가 모든 폭에서 세로형이라 393px에서 하트가
포스터 위에 맨몸으로 앉았다. 근본 원인이 한 곳이므로 호출부 두 곳의
pr-10 hack과 같은 거짓 주석도 함께 지운다."
```

---

### Task 3: 페이지 배경과 카드 표면의 대비를 만든다

`--color-page`(`#f7f8f7`)와 `--color-surface`(`#ffffff`)의 차이가 거의 없어 카드가 배경에 녹는다. 절취선 노치는 `bg-page`로 카드를 뚫린 것처럼 보이게 하는데, 두 색이 같으면 노치가 보이지 않는다.

**Files:**
- Modify: `frontend/src/index.css:53`
- Test: 시각 확인 + 기존 스냅샷 없음

**Interfaces:**
- Consumes: 없음
- Produces: 카드 경계가 테두리 없이도 읽히는 배경. Task 8~11의 선반이 이 위에 놓인다.

- [ ] **Step 1: 토큰을 바꾼다**

```css
--color-page: #f1f4f2;
```

- [ ] **Step 2: 노치가 드러나는 곳이 없는지 확인한다**

`bg-page`를 노치 색으로 쓰는 곳은 둘이다 — `features/market/TicketTear.tsx`의 `NOTCH`, `features/market/PopularHero.tsx`의 절취선. 두 카드가 `bg-page` 위에 놓여 있어야 노치가 구멍으로 보인다. 선반 구획에 배경색을 주지 않는다.

Run: `cd frontend && npm run dev` 후 `/`와 `/lastcall`에서 배너 카드의 절취선 좌우 노치가 회색 원이 아니라 파인 자국으로 보이는지 본다.

- [ ] **Step 3: 전체 테스트와 빌드**

Run: `cd frontend && npm run test && npm run build`
Expected: PASS

- [ ] **Step 4: 커밋**

```bash
git add frontend/src/index.css
git commit -m "style(frontend): 페이지 배경과 카드 표면의 대비를 만든다

page #f7f8f7과 surface #ffffff의 차이가 1%도 되지 않아 카드가 테두리로만
서 있었다. 절취선 노치는 bg-page로 카드를 뚫린 것처럼 보이게 하는 장치라
두 색이 같으면 구멍이 아니라 옅은 원으로 보인다."
```

---

### Task 4: `popular`에 `genre` 필터를 더한다

**Files:**
- Modify: `backend/src/main/java/com/getit/performance/PerformanceController.java:66`, `:167-181`
- Modify: `backend/src/main/java/com/getit/performance/PerformanceViewService.java` (`popular`)
- Modify: `backend/src/main/java/com/getit/performance/PerformanceViewRepository.java:58-85`
- Modify: `docs/requirements/performance-catalog-requirements.md` (§3 · §7 · §9)
- Modify: `docs/api/performance-catalog-api.md` (`popular` 쿼리 표)
- Test: `backend/src/test/java/com/getit/performance/PerformanceViewApiTest.java`

**Interfaces:**
- Consumes: 없음
- Produces: `PerformanceViewService.popular(int limit, String genre, Instant now)` — `genre`가 `null`이면 전체. `GET /api/performances/popular?genre=<문자열>`.

- [ ] **Step 1: 요구사항을 먼저 쓴다**

`docs/requirements/performance-catalog-requirements.md` 세 곳에 넣는다.

§3 매니페스트 표(`PERF-VIEW-004` 다음 줄):

```markdown
| PERF-VIEW-005 | The popular list accepts an optional genre filter and ranks only performances of that genre, keeping the window and eligibility rules of PERF-VIEW-002. |
```

§7 한국어 요구사항(`PERF-VIEW-004` 불릿 다음):

```markdown
- **PERF-VIEW-005** 인기 목록은 선택적인 장르 필터를 받는다. 장르를 주면 그 장르의 공연만 순위를 매기고, 창 길이와 포함 조건은 `PERF-VIEW-002` 그대로다. 없는 장르는 빈 목록이며 오류가 아니다.
  - 클라이언트가 전체 목록을 받아 거를 수 없다. 상한이 20건이라 상위 20건 안에 그 장르가 없으면 화면이 빈다 — 검색의 장르 필터가 서버로 내려간 것과 같은 이유다(`SRCH-FLT-010`).
```

§9 인수조건 표:

```markdown
| AC-PERF-VIEW-005 | 최근 24시간 조회가 뮤지컬 공연 11은 30건·연극 공연 12는 90건이고 둘 다 거래 가능한 매물이 있다 | 구매자가 장르를 뮤지컬로 지정해 인기 목록을 조회한다 | 공연 11만 목록에 있다. 조회 수가 더 많아도 다른 장르는 담기지 않는다 |
```

- [ ] **Step 2: 실패하는 테스트를 쓴다**

`backend/src/test/java/com/getit/performance/PerformanceViewApiTest.java`에 추가한다. 기존 테스트가 공연과 조회를 만드는 방식을 그대로 따른다.

```java
@Test
void 인기_목록은_장르로_거른다() throws Exception {
    // given: 뮤지컬 공연 하나와 연극 공연 하나가 각각 조회·매물을 갖는다
    long musical = 매물있는공연(" 뮤지컬");
    long play = 매물있는공연("연극");
    조회(musical, 3);
    조회(play, 9);

    mockMvc.perform(get("/api/performances/popular").param("genre", "뮤지컬"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items.length()").value(1))
            .andExpect(jsonPath("$.items[0].performanceId").value(musical));
}

@Test
void 없는_장르는_빈_목록이다() throws Exception {
    mockMvc.perform(get("/api/performances/popular").param("genre", "없는장르"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items").isEmpty());
}

@Test
void 장르를_주지_않으면_기존과_같다() throws Exception {
    long musical = 매물있는공연("뮤지컬");
    long play = 매물있는공연("연극");
    조회(musical, 3);
    조회(play, 9);

    mockMvc.perform(get("/api/performances/popular"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items.length()").value(2))
            .andExpect(jsonPath("$.items[0].performanceId").value(play));
}
```

- [ ] **Step 3: 실패를 확인한다**

Run: `./gradlew test --tests "com.getit.performance.PerformanceViewApiTest"`
Expected: FAIL — `genre`는 지금 허용 파라미터가 아니라 400이다.

- [ ] **Step 4: 허용 파라미터에 넣는다**

`PerformanceController.java:66`:

```java
private static final Set<String> POPULAR_QUERY_PARAMETERS = Set.of("limit", "genre");
```

그리고 `:170` 시그니처에 파라미터를 더한다.

```java
public PopularPerformanceResponse getPopular(
        @Parameter(description = "조회 개수, 기본 5·최대 20", example = "5")
        @RequestParam(required = false, defaultValue = "5") int limit,
        @Parameter(description = "장르. 생략하면 전체", example = "뮤지컬")
        @RequestParam(required = false) String genre,
        HttpServletRequest request) {
    requireOnly(request, POPULAR_QUERY_PARAMETERS);
    List<PopularPerformanceResponse.Item> items = viewService.popular(limit, genre, Instant.now()).stream()
```

- [ ] **Step 5: `WHERE` 절을 새로 만든다**

`PerformanceViewRepository.popular()`의 바깥 쿼리에는 `WHERE`가 없다. `JdbcClient`는 명명 파라미터라 조건부 필터는 SQL 문자열 분기가 된다.

```java
List<PopularRow> popular(Instant since, Instant now, int limit, String genre) {
    String genreFilter = genre == null ? "" : " WHERE p.genre = :genre";
    var spec = jdbc.sql("""
                    SELECT p.id AS performance_id, p.title, p.genre, p.venue_name, p.poster_url,
                           v.view_count, a.listing_count, a.lowest_unit_price
                    FROM (SELECT performance_id, COUNT(*) AS view_count
                          FROM performance_view
                          WHERE viewed_at >= :since
                          GROUP BY performance_id) v
                    JOIN performance p ON p.id = v.performance_id
                    JOIN (SELECT s.performance_id,
                                 COUNT(*) AS listing_count,
                                 MIN(%s) AS lowest_unit_price
                          FROM listing l
                          JOIN performance_session s ON s.id = l.session_id
                          LEFT JOIN listing_dutch d ON d.listing_id = l.id
                          WHERE l.status = 'AVAILABLE' AND l.deleted_at IS NULL
                          GROUP BY s.performance_id) a ON a.performance_id = p.id%s
                    ORDER BY v.view_count DESC, p.id ASC
                    LIMIT :limit
                    """.formatted(UNIT_PRICE, genreFilter))
            .param("since", since)
            .param("now", now)
            .param("limit", limit);
    if (genre != null) {
        spec = spec.param("genre", genre);
    }
    return spec.query((rs, rowNum) -> new PopularRow(...)).list();
}
```

`PerformanceViewService.popular`도 `String genre`를 받아 그대로 넘긴다. `limit` 검증 로직은 건드리지 않는다.

- [ ] **Step 6: 테스트를 돌린다**

Run: `./gradlew test --tests "com.getit.performance.*"`
Expected: PASS. 기존 미지 파라미터 테스트는 `window`를 쓰므로 영향이 없다.

- [ ] **Step 7: API 문서를 고친다**

`docs/api/performance-catalog-api.md`의 `GET /api/performances/popular` 쿼리 표에 행을 더하고, 요구사항 줄에 `PERF-VIEW-005`를 더한다.

```markdown
| `genre` | string | 없음 | 장르. 생략하면 전체. 값 검증은 하지 않으며 없는 장르는 빈 목록이다 |
```

- [ ] **Step 8: 문서 검증 넷을 돌린다**

```bash
cd /Users/wolyong/workspace/S15P21B105
for f in docs/requirements/*.md; do awk -F'|' -v F="$f" '$2 ~ /^ [A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ | $/,"",id); m[id]++ } $2 ~ /^ AC-[A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ AC-| $/,"",id); a[id]++ } END { d=0; for(i in m) if(!(i in a)) d++; for(i in a) if(!(i in m)) d++; printf "%-50s %d/%d mismatch=%d\n", F, length(m), length(a), d }' "$f"; done
grep -hoE '^### (GET|POST|PATCH|PUT|DELETE) /api/[^ ]*' docs/api/*.md | sort | uniq -d
grep -rnE 'TB[D]|TO[D]O|미[정]|추후 [결]정' docs/
python3 backend/tools/api-diff.py
```

Expected: `performance-catalog-requirements.md 38/38 mismatch=0`, 경로 중복 없음, 금지어 없음, api-diff의 "명세 없음" 0.

- [ ] **Step 9: 커밋**

```bash
git add backend/src/main/java/com/getit/performance backend/src/test/java/com/getit/performance docs/requirements/performance-catalog-requirements.md docs/api/performance-catalog-api.md
git commit -m "feat(market): 인기 목록에 장르 필터를 더한다

홈의 장르 탭이 장르별 순위를 요구한다. 클라이언트에서 거를 수 없는 이유는
상한이 20건이라 상위 20건 안에 그 장르가 한 건도 없으면 탭이 통째로 비기
때문이다 — 검색의 장르 필터가 서버로 내려간 것과 같은 실패 양상이다
(PERF-VIEW-005).

바깥 쿼리에 WHERE 절이 없어 조건부 필터는 SQL 문자열 분기가 됐다."
```

---

### Task 5: `popular` 응답에 카드가 필요한 필드 넷을 더한다

지금 응답으로는 순위 카드를 그릴 수 없다. `startsOn`·`endsOn`·`dutchListingCount`·`lowestNormalPrice`가 없고, `lowestUnitPrice`는 더치 계산값을 포함해 공연 카드에 쓰면 `SRCH-FLT-003` 위반이다. S15P21B105-164가 요구한 것이 여기 포함된다.

**Files:**
- Modify: `backend/src/main/java/com/getit/performance/dto/PopularPerformanceResponse.java`
- Modify: `backend/src/main/java/com/getit/performance/PerformanceViewRepository.java`
- Modify: `backend/src/main/java/com/getit/performance/PerformanceController.java:175-178`
- Modify: `docs/api/performance-catalog-api.md`
- Test: `backend/src/test/java/com/getit/performance/PerformanceViewApiTest.java`

**Interfaces:**
- Consumes: Task 4의 `popular(int, String, Instant)`
- Produces: `PopularPerformanceResponse.Item(long performanceId, String title, String genre, String venueName, String posterUrl, String startsOn, String endsOn, long viewCount, long listingCount, long dutchListingCount, Integer lowestNormalPrice, int lowestUnitPrice)`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```java
@Test
void 인기_목록은_카드가_쓸_필드를_담는다() throws Exception {
    long id = 매물있는공연("뮤지컬");   // NORMAL 매물 1건 34000원
    조회(id, 1);

    mockMvc.perform(get("/api/performances/popular"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items[0].startsOn").isNotEmpty())
            .andExpect(jsonPath("$.items[0].endsOn").isNotEmpty())
            .andExpect(jsonPath("$.items[0].dutchListingCount").value(0))
            .andExpect(jsonPath("$.items[0].lowestNormalPrice").value(34000));
}

@Test
void NORMAL_매물이_없으면_lowestNormalPrice는_null이다() throws Exception {
    long id = 더치매물만있는공연("연극");
    조회(id, 1);

    mockMvc.perform(get("/api/performances/popular"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items[0].lowestNormalPrice").doesNotExist())
            .andExpect(jsonPath("$.items[0].dutchListingCount").value(1));
}
```

- [ ] **Step 2: 실패를 확인한다**

Run: `./gradlew test --tests "com.getit.performance.PerformanceViewApiTest"`
Expected: FAIL — 네 필드가 응답에 없다.

- [ ] **Step 3: DTO를 넓힌다**

```java
public record Item(long performanceId, String title, String genre, String venueName, String posterUrl,
        String startsOn, String endsOn, long viewCount, long listingCount, long dutchListingCount,
        Integer lowestNormalPrice, int lowestUnitPrice) {
}
```

`lowestNormalPrice`는 `Integer`다. NORMAL 매물이 없으면 `null`이고 0이나 정가로 대체하지 않는다(`PERF-BROWSE-001`).

- [ ] **Step 4: 쿼리에 집계 셋을 더한다**

매물 집계 서브쿼리에 더치 건수와 NORMAL 최저가를 같이 센다. 조회 집계와 매물 집계를 분리해 둔 기존 구조(주석이 이유를 적어 두었다)를 유지한다.

```sql
JOIN (SELECT s.performance_id,
             COUNT(*) AS listing_count,
             SUM(CASE WHEN l.type = 'DUTCH' THEN 1 ELSE 0 END) AS dutch_listing_count,
             MIN(CASE WHEN l.type = 'NORMAL' THEN l.unit_price END) AS lowest_normal_price,
             MIN(%s) AS lowest_unit_price
      FROM listing l
      JOIN performance_session s ON s.id = l.session_id
      LEFT JOIN listing_dutch d ON d.listing_id = l.id
      WHERE l.status = 'AVAILABLE' AND l.deleted_at IS NULL
      GROUP BY s.performance_id) a ON a.performance_id = p.id
```

`SELECT` 목록에 `p.starts_on`, `p.ends_on`, `a.dutch_listing_count`, `a.lowest_normal_price`를 더하고 `PopularRow`를 같이 넓힌다. `lowest_normal_price`는 `rs.getObject("lowest_normal_price", Integer.class)`로 읽어 `null`을 보존한다. `MIN(CASE WHEN ...)`은 NORMAL이 없으면 `NULL`이다.

`GET /api/performances`가 같은 값을 어떻게 세는지 `PerformanceRepository`에서 확인하고 식이 어긋나지 않게 맞춘다 — 두 목록의 `매물 N건`이 다르면 화면이 갈라진다.

- [ ] **Step 5: 컨트롤러 매핑을 맞춘다**

`PerformanceController.java:175-178`의 `new PopularPerformanceResponse.Item(...)` 인자를 새 순서로 채운다.

- [ ] **Step 6: 테스트를 돌린다**

Run: `./gradlew test --tests "com.getit.performance.*"`
Expected: PASS

- [ ] **Step 7: API 문서를 고친다**

`docs/api/performance-catalog-api.md`의 `popular` 예시 JSON과 필드 표에 넷을 더한다. `lowestUnitPrice` 행에는 **공연 카드에 쓰지 말라**는 경고를 남긴다.

```markdown
| `lowestNormalPrice` | NORMAL 매물의 최저 단가. NORMAL 매물이 없으면 `null`(`PERF-BROWSE-001`). **공연 카드가 쓰는 값은 이것이다** |
| `lowestUnitPrice` | 더치 매물의 조회 시점 계산값을 포함한 최저 유효단가. **공연 카드에 적지 않는다**(`SRCH-FLT-003`) — 새로고침마다 값이 바뀐다 |
| `startsOn` · `endsOn` | 공연 기간. 카드의 기간 줄 |
| `dutchListingCount` | 자동인하 매물 수. 카드의 배지 |
```

- [ ] **Step 8: 문서 검증 넷을 돌린다** (Task 4 Step 8과 같은 명령)

- [ ] **Step 9: 커밋**

```bash
git add backend/src/main/java/com/getit/performance backend/src/test/java/com/getit/performance docs/api/performance-catalog-api.md
git commit -m "feat(market): 인기 목록 응답에 공연 카드가 쓰는 값을 담는다

지금 응답으로는 공연 카드를 그릴 수 없었다. 기간·자동인하 건수가 없고,
lowestUnitPrice는 더치 매물의 조회 시점 계산값을 포함해 공연 카드에 적으면
새로고침마다 값이 바뀐다(SRCH-FLT-003). NORMAL 최저가를 따로 담고
매물이 없으면 null로 둔다(PERF-BROWSE-001)."
```

---

### Task 6: `GET /api/home/recent-listings`를 신설한다

**Files:**
- Create: `backend/src/main/java/com/getit/listing/RecentListingController.java`, `RecentListingService.java`, `RecentListingRepository.java`, `dto/RecentListingResponse.java`
- Modify: `backend/src/main/java/com/getit/common/security/SecurityConfig.java:88`
- Modify: `docs/requirements/listing-requirements.md`, `docs/api/listing-api.md`, `docs/api/listing-api-review-table.md`, `docs/conventions/rest-api-convention.md`, `docs/erd/getit-erd.md`, `docs/README.md`
- Test: `backend/src/test/java/com/getit/listing/RecentListingApiTest.java`

**Interfaces:**
- Consumes: 없음
- Produces: `GET /api/home/recent-listings?limit=<1..12>` → `{ items: [...], pricedAt: "<ISO8601>" }`. 항목은 `HomeDutchResponse`와 같은 모양에 `createdAt`이 더해지고 `dutch`가 선택적이다.

- [ ] **Step 1: 요구사항을 먼저 쓴다**

`docs/requirements/listing-requirements.md` 세 곳.

§3 매니페스트:

```markdown
| LIST-HOME-001 | The home recent feed returns sellable listings ordered by registration time, newest first, including both normal and dutch listings. |
```

§7 한국어 요구사항:

```markdown
- **LIST-HOME-001** 홈의 최신 매물 목록은 판매 가능한 매물을 등록 시각 역순으로 최대 `limit`건 담는다. 일반 매물과 더치 매물을 함께 담으며, 시작하지 않은 더치 매물은 제외한다.
  - 가격·`pricedAt`·할인율 계산은 여기서 다시 정하지 않는다. `LIST-DUTCH-001`·`LIST-DUTCH-008`·`LIST-PRICE-005`가 정본이다.
  - 시작 전 더치를 빼는 이유는 값이 틀려서가 아니다 — `ListingPricing.unitPriceAt`은 하락이 시작하지 않았으면 시작가를 그대로 돌려준다. 문제는 카드가 아직 내려가지 않은 가격을 "내려가는 중"으로 보여주고 도래하지 않은 하락 일정을 카운트다운한다는 것이다. 등록 시각 역순 정렬에서는 그런 매물이 맨 앞에 온다.
```

§9 인수조건:

```markdown
| AC-LIST-HOME-001 | 방금 등록된 예약 시작 더치 매물 A와 10분 전 등록된 일반 매물 B가 있고 A의 옥션 시작 시각은 미래다 | 누구나 홈 최신 매물을 조회한다 | B만 목록에 있다. A는 시작 전이므로 담기지 않는다 |
```

- [ ] **Step 2: 실패하는 테스트를 쓴다**

`RecentListingApiTest.java`를 새로 만든다. 기존 홈 더치 API 테스트의 픽스처 방식을 그대로 따른다.

```java
@Test
void 등록_역순으로_담는다() throws Exception {
    long older = 일반매물(Instant.now().minus(Duration.ofHours(2)));
    long newer = 일반매물(Instant.now().minus(Duration.ofMinutes(5)));

    mockMvc.perform(get("/api/home/recent-listings"))
            .andExpect(status().isOk())
            .andExpect(header().string("Cache-Control", containsString("no-store")))
            .andExpect(jsonPath("$.items[0].listingId").value(newer))
            .andExpect(jsonPath("$.items[1].listingId").value(older))
            .andExpect(jsonPath("$.pricedAt").isNotEmpty());
}

@Test
void 시작하지_않은_더치는_담지_않는다() throws Exception {
    long pending = 더치매물(Instant.now().plus(Duration.ofHours(1)));  // 방금 등록, 시작은 미래
    long normal = 일반매물(Instant.now().minus(Duration.ofHours(1)));

    mockMvc.perform(get("/api/home/recent-listings"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items.length()").value(1))
            .andExpect(jsonPath("$.items[0].listingId").value(normal));
}

@Test
void limit는_1에서_12이고_벗어나면_422다() throws Exception {
    mockMvc.perform(get("/api/home/recent-listings").param("limit", "0"))
            .andExpect(status().isUnprocessableEntity());
    mockMvc.perform(get("/api/home/recent-listings").param("limit", "13"))
            .andExpect(status().isUnprocessableEntity());
    mockMvc.perform(get("/api/home/recent-listings").param("limit", "abc"))
            .andExpect(status().isUnprocessableEntity());
}

@Test
void 모르는_파라미터와_중복_키는_400이다() throws Exception {
    mockMvc.perform(get("/api/home/recent-listings").param("sort", "RECENT"))
            .andExpect(status().isBadRequest());
    mockMvc.perform(get("/api/home/recent-listings").param("limit", "1").param("limit", "2"))
            .andExpect(status().isBadRequest());
}

@Test
void 비로그인도_조회한다() throws Exception {
    mockMvc.perform(get("/api/home/recent-listings")).andExpect(status().isOk());
}
```

- [ ] **Step 3: 실패를 확인한다**

Run: `./gradlew test --tests "com.getit.listing.RecentListingApiTest"`
Expected: FAIL — 404. 엔드포인트가 없다.

- [ ] **Step 4: 컨트롤러를 만든다**

`HomeDutchController`를 그대로 본뜬다. **`requireOnly`를 쓰지 않는다** — 그 헬퍼는 중복 키를 400으로 만들지 않는데 `listing-api.md`가 중복 키 400을 계약으로 적어 두었다.

```java
@RestController
@Tag(name = "홈", description = "홈 화면이 쓰는 공개 목록")
@SecurityRequirements
public class RecentListingController {

    private final RecentListingService service;

    public RecentListingController(RecentListingService service) {
        this.service = service;
    }

    @GetMapping("/api/home/recent-listings")
    @Operation(summary = "방금 올라온 매물", description = "판매 가능한 매물을 등록 역순으로 최대 limit개. 더치 매물의 가격은 pricedAt 한 시각으로 계산합니다.")
    @Parameter(name = "limit", in = ParameterIn.QUERY, schema = @Schema(type = "integer", minimum = "1", maximum = "12", defaultValue = "5"))
    public ResponseEntity<RecentListingResponse.Page> recentListings(
            @Parameter(hidden = true) @RequestParam Map<String, String> query, HttpServletRequest request) {
        if (query.keySet().stream().anyMatch(key -> !"limit".equals(key))
                || request.getParameterMap().values().stream().anyMatch(values -> values.length != 1)) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.recent(limit(query.get("limit"))));
    }

    private static int limit(String raw) {
        if (raw == null) {
            return RecentListingService.DEFAULT_LIMIT;
        }
        try {
            int value = Integer.parseInt(raw);
            if (value < 1 || value > RecentListingService.MAX_LIMIT) {
                throw invalidLimit();
            }
            return value;
        } catch (NumberFormatException e) {
            throw invalidLimit();
        }
    }

    private static ApiException invalidLimit() {
        return ApiException.validation(List.of(new FieldErrorItem("limit", "VALIDATION_FAILED", "1 이상 12 이하의 정수여야 합니다.")));
    }
}
```

- [ ] **Step 5: 리포지토리의 적격 조건을 쓴다**

`HomeDutchRepository`의 술어를 재사용하되 `l.type = 'DUTCH'` 제약만 뺀다. 더치 조인은 `LEFT JOIN`이고, 더치일 때만 시작 여부를 확인한다.

```sql
WHERE l.status = 'AVAILABLE'
  AND l.deleted_at IS NULL
  AND l.permanently_deleted_at IS NULL
  AND s.starts_at > :now
  AND (l.type <> 'DUTCH' OR d.started_at <= :now)
ORDER BY l.created_at DESC, l.id DESC
LIMIT :limit
```

현재가·할인율은 `HomeDutchRepository`가 쓰는 `UNIT_PRICE` 식을 그대로 쓴다. 일반 매물은 `l.unit_price`가 곧 현재가다.

- [ ] **Step 6: 서비스와 DTO를 만든다**

`RecentListingService.recent(int limit)`는 서버 시각을 한 번 고정해 `pricedAt`으로 쓰고 리포지토리에 넘긴다. `DEFAULT_LIMIT = 5`, `MAX_LIMIT = 12`.

`RecentListingResponse.Page(List<Item> items, Instant pricedAt)`, `Item`은 `HomeDutchResponse.Item`에 `Instant createdAt`을 더하고 `dutch`를 nullable로 둔 것이다.

- [ ] **Step 7: 공개 경로에 넣는다**

`SecurityConfig.java:88`의 허용목록에 `/api/home/recent-listings`를 더한다. 빠뜨리면 비로그인 401이다 — Step 2의 마지막 테스트가 잡는다.

- [ ] **Step 8: 테스트를 돌린다**

Run: `./gradlew test --tests "com.getit.listing.*"`
Expected: PASS

- [ ] **Step 9: 문서 여섯 곳을 고친다**

- `docs/api/listing-api.md` — `### GET /api/home/recent-listings` 절 신설(dutch 절을 본뜬다), 목차, §1.3 공개 읽기 목록, §6.1·§6.2의 `LIST-HOME-001` 행, 헤더의 "동결된 38개 `LIST-*`" → 40, "엔드포인트는 정확히 9개다" → 10
- `docs/api/listing-api-review-table.md` — 행 하나
- `docs/conventions/rest-api-convention.md` §2.1 — 공개 읽기 엔드포인트 표. 이 표에 없으면 인증 필요로 읽힌다
- `docs/erd/getit-erd.md` — `ix_listing_recovery` 행의 근거 ID에 `LIST-HOME-001` 추가. 인덱스는 새로 만들지 않는다. 기존 `(status, deleted_at, created_at, id)`가 이 필터와 정렬을 덮는다
- `docs/README.md` — 요구사항 총계, 엔드포인트 총계, `listing-requirements`의 `LIST-*` 개수, `performance-catalog`의 `PERF-*` 개수, `listing-api.md`의 엔드포인트 개수

**주의:** `listing-api.md` §6.2 전수표에 `LIST-REG-008` 행이 원래 빠져 있다. 개수 문구를 손대는 김에 그 행도 넣는다.

- [ ] **Step 10: 문서 검증 넷을 돌린다** (Task 4 Step 8과 같은 명령)

Expected: `listing-requirements.md 40/40 mismatch=0`, api-diff의 "명세 없음" 0.

- [ ] **Step 11: 커밋**

```bash
git add backend/src/main/java/com/getit/listing backend/src/main/java/com/getit/common/security/SecurityConfig.java backend/src/test/java/com/getit/listing/RecentListingApiTest.java docs/
git commit -m "feat(market): 홈의 최신 매물 목록을 연다

공개로 최신순 매물을 주는 경로가 없었다. 검색은 PRICE_ASC 하나로 동결돼 있고
search-api.md 7절이 검색에 홈 전용 파라미터를 더하지 말라고 적어 두었으므로
홈 전용 엔드포인트가 규약상 유일한 길이다.

시작하지 않은 더치 매물을 반드시 뺀다. 등록 역순 정렬이라 그런 매물이 맨 앞에
오는데, 하락이 아직 시작하지 않아 시작가 그대로인 가격을 카드가 내려가는 중으로
보여주고 도래하지 않은 하락 일정을 카운트다운하게 된다(LIST-HOME-001)."
```

---

### Task 7: 최신 매물 API 클라이언트를 만든다

**Files:**
- Create: `frontend/src/api/recentListings.ts`, `frontend/src/api/recentListings.test.ts`
- Modify: `frontend/src/api/catalog.ts` (popular 응답 타입)

**Interfaces:**
- Consumes: Task 5·6의 응답 계약
- Produces: `loadRecentListings(limit?: number, signal?: AbortSignal): Promise<RecentListingPage>`, `type RecentListingItem`, `type RecentListingPage = { items: RecentListingItem[]; pricedAt: string }`. `catalog.ts`의 popular 항목 타입에 `startsOn` `endsOn` `dutchListingCount` `lowestNormalPrice` 추가.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`frontend/src/api/homeDutch` 테스트와 같은 방식으로 응답 검증기를 확인한다.

```ts
it('형식이 어긋난 응답은 거부한다', async () => {
  fetchMock.mockResolvedValueOnce(json({ items: [{ listingId: 'x' }], pricedAt: '2026-09-20T10:00:00+09:00' }))
  await expect(loadRecentListings()).rejects.toThrow()
})

it('더치가 아닌 항목은 dutch가 없어도 통과한다', async () => {
  fetchMock.mockResolvedValueOnce(json({ items: [normalItem], pricedAt: '2026-09-20T10:00:00+09:00' }))
  const page = await loadRecentListings()
  expect(page.items[0].type).toBe('NORMAL')
  expect(page.items[0].dutch).toBeNull()
})
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd frontend && npm run test -- recentListings`
Expected: FAIL — 모듈이 없다.

- [ ] **Step 3: 클라이언트를 만든다**

`frontend/src/api/homeDutch.ts`의 구조를 그대로 따른다 — 같은 `object`/`integer`/`nullableString`/`dateTime` 검사, 같은 `invalidResponse()` 패턴. 다른 점은 `type`이 `'NORMAL' | 'DUTCH'`이고 `dutch`가 `null`일 수 있으며 `createdAt`이 있다는 것뿐이다.

```ts
export type RecentListingItem = Omit<HomeDutchItem, 'type' | 'dutch'> & {
  type: 'NORMAL' | 'DUTCH'
  createdAt: string
  dutch: HomeDutchItem['dutch'] | null
}
export type RecentListingPage = { items: RecentListingItem[]; pricedAt: string }

export async function loadRecentListings(limit = 5, signal?: AbortSignal): Promise<RecentListingPage> {
  const response = await apiRequest<unknown>(`/api/home/recent-listings${toQuery({ limit })}`, { signal })
  return parse(response)
}
```

- [ ] **Step 4: `catalog.ts`의 popular 타입을 넓힌다**

```ts
export type PopularPerformance = {
  performanceId: number
  title: string
  genre: string | null
  venueName: string | null
  posterUrl: string | null
  startsOn: string | null
  endsOn: string | null
  viewCount: number
  listingCount: number
  dutchListingCount: number
  lowestNormalPrice: number | null
  lowestUnitPrice: number
}
```

- [ ] **Step 5: 테스트를 돌린다**

Run: `cd frontend && npm run test -- api/ && npm run build`
Expected: PASS

- [ ] **Step 6: 커밋**

```bash
git add frontend/src/api
git commit -m "feat(market): 최신 매물 API 클라이언트를 더한다

homeDutch.ts의 응답 검증 구조를 그대로 따른다. 다른 점은 type이 두 값이고
dutch가 null일 수 있다는 것뿐이다."
```

---

### Task 8: `HomeShelf`를 만든다

제목 줄과 가로 트랙을 묶는 래퍼. **트랙은 새로 짜지 않고 기존 `Carousel`을 감싼다.**

**Files:**
- Create: `frontend/src/features/market/HomeShelf.tsx`, `HomeShelf.test.tsx`

**Interfaces:**
- Consumes: `features/common/Carousel`
- Produces:

```tsx
export default function HomeShelf({ title, to, label, children }: {
  title: string
  to?: string          // 있으면 제목 오른쪽에 전체보기 링크
  label: string        // 트랙의 aria-label
  children: ReactNode  // <li> 목록
}): JSX.Element
```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```tsx
it('제목과 전체보기 링크를 그리고 카드를 트랙에 담는다', () => {
  render(
    <MemoryRouter>
      <HomeShelf title="많이 본 공연" to="/ranking" label="많이 본 공연 목록">
        <li>카드</li>
      </HomeShelf>
    </MemoryRouter>,
  )
  expect(screen.getByRole('heading', { name: '많이 본 공연' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /전체보기/ })).toHaveAttribute('href', '/ranking')
  expect(screen.getByLabelText('많이 본 공연 목록')).toBeInTheDocument()
})

it('to가 없으면 전체보기를 그리지 않는다', () => {
  render(<MemoryRouter><HomeShelf title="방금 올라온 매물" label="목록"><li>카드</li></HomeShelf></MemoryRouter>)
  expect(screen.queryByRole('link', { name: /전체보기/ })).not.toBeInTheDocument()
})
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd frontend && npm run test -- HomeShelf`
Expected: FAIL — 모듈이 없다.

- [ ] **Step 3: 구현한다**

```tsx
import { type ReactNode } from 'react'
import { Link } from 'react-router'
import Carousel from '../common/Carousel'

/**
 * 홈의 가로 구획 하나. 제목 줄과 트랙만 소유하고 카드는 받는다.
 *
 * 트랙을 직접 짜지 않는다 — `Carousel`이 Embla로 드래그·스냅·끝 감지·데스크톱 화살표를
 * 이미 준다. 가로로 넘겨 보는 목록의 정본은 그쪽이다.
 */
export default function HomeShelf({ title, to, label, children }: {
  title: string
  to?: string
  label: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={`shelf-${label}`} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id={`shelf-${label}`} className="text-base font-extrabold text-ink">{title}</h2>
        {to && <Link to={to} className="text-sm font-semibold text-ink-secondary">전체보기</Link>}
      </div>
      <Carousel label={label}>{children}</Carousel>
    </section>
  )
}
```

제목 크기는 `frontend/CLAUDE.md`의 `text-base font-extrabold`를 따른다. 기존 `MarketPage`와 `PopularHero`는 `text-xl`이라 어긋나 있으므로, **Task 11에서 어느 쪽으로 통일할지 정하고 문서나 코드 한쪽을 같은 PR에서 고친다.**

- [ ] **Step 4: 절취선 카드를 넣을지 정한다**

`Carousel`의 트랙은 `gap-2`(8px)인데 `frontend/CLAUDE.md`는 "노치 16px < 카드 간격 24px"을 규정한다. 선반에 절취선 카드를 넣으면 이웃 노치가 붙어 모래시계처럼 보인다. **선반 카드에는 절취선을 넣지 않는다**를 기본으로 하고, 넣어야 하면 `Carousel`의 `gap-2`를 `gap-6`으로 올린 뒤 `ChatSearchPage`에서 회귀를 확인한다.

- [ ] **Step 5: 테스트를 돌린다**

Run: `cd frontend && npm run test -- HomeShelf ChatSearchPage`
Expected: PASS

- [ ] **Step 6: 커밋**

```bash
git add frontend/src/features/market/HomeShelf.tsx frontend/src/features/market/HomeShelf.test.tsx
git commit -m "feat(market): 홈 가로 구획 래퍼를 더한다

제목 줄과 전체보기만 소유하고 트랙은 기존 Carousel에 맡긴다. 가로로 넘겨 보는
목록의 정본은 그쪽이고, 새로 짜면 드래그·스냅·끝 감지를 다시 만들게 된다."
```

---

### Task 9: 많이 본 공연 구획

**Files:**
- Create: `frontend/src/api/usePopularShelf.ts`, `usePopularShelf.test.ts`
- Create: `frontend/src/features/market/PopularShelfSection.tsx`

**Interfaces:**
- Consumes: Task 7의 `PopularPerformance`, Task 8의 `HomeShelf`
- Produces: `usePopularShelf(genre: string): { items: PopularPerformance[]; loading: boolean; error: Error | null; retry: () => void }` — 5건 미만이면 `items`가 빈 배열이다. `PopularShelfSection`은 `items`가 비면 `null`을 반환한다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```ts
it('5건 미만이면 빈 목록을 돌려준다', async () => {
  fetchMock.mockResolvedValueOnce(json({ items: fourItems, windowHours: 24 }))
  const { result } = renderHook(() => usePopularShelf('뮤지컬'))
  await waitFor(() => expect(result.current.loading).toBe(false))
  expect(result.current.items).toHaveLength(0)
  expect(result.current.error).toBeNull()
})

it('5건 이상이면 그대로 돌려준다', async () => {
  fetchMock.mockResolvedValueOnce(json({ items: fiveItems, windowHours: 24 }))
  const { result } = renderHook(() => usePopularShelf('뮤지컬'))
  await waitFor(() => expect(result.current.items).toHaveLength(5))
})

it('실패하면 다른 데이터로 갈아타지 않고 오류를 그대로 준다', async () => {
  fetchMock.mockRejectedValueOnce(new Error('boom'))
  const { result } = renderHook(() => usePopularShelf('뮤지컬'))
  await waitFor(() => expect(result.current.error).not.toBeNull())
  expect(fetchMock).toHaveBeenCalledTimes(1)
})
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd frontend && npm run test -- usePopularShelf`
Expected: FAIL

- [ ] **Step 3: 훅을 구현한다**

`usePerformanceBrowse`의 상태 구조(`{ items, loading, error, retry }`, `AbortController`, StrictMode 두 번째 효과 처리)를 그대로 따른다.

```ts
/** 순위로 부르려면 최소 이만큼은 있어야 한다. 한 줄에 데스크톱 5장이 보인다. */
const MIN_RANKED = 5

// 부족하면 다른 목록으로 갈아타지 않는다. 출처와 제목이 탭마다 몰래 바뀌면 사용자는
// 순위가 왜 사라졌는지 알 수 없고, 로딩 중 제목이 한 번 튄다.
// features/home-dutch/README.md: preview 데이터가 production 오류의 fallback이 되는 경로는 없다.
const items = page.items.length >= MIN_RANKED ? page.items : []
```

- [ ] **Step 4: 구획 컴포넌트를 만든다**

장르 탭은 기존 `GenreChips`를 쓰고, 카드는 `PerformanceCard` + `WishHeart`에 순위 번호를 겹친다. 번호는 포스터 좌하단, 어두운 그라디언트 위에 올려 어떤 포스터에서도 읽히게 한다.

```tsx
if (loading) return <ListingListSkeleton count={3} message="많이 본 공연을 불러오는 중이에요." />
if (error) return <ErrorState error={error} title="많이 본 공연을 불러오지 못했어요." action={<Button onClick={retry}>다시 시도</Button>} />
if (items.length === 0) return null
```

카드에 넘길 값은 Task 5가 더한 필드에서 온다. **`lowestUnitPrice`를 쓰지 않는다.**

```tsx
item={{
  id: p.performanceId,
  title: p.title,
  genre: p.genre,
  venueName: p.venueName,
  posterUrl: p.posterUrl,
  periodLabel: periodLabel(p.startsOn, p.endsOn),
  availableListingCount: p.listingCount,
  lowestNormalPrice: p.lowestNormalPrice,
  dutchListingCount: p.dutchListingCount,
}}
```

- [ ] **Step 5: 테스트를 돌린다**

Run: `cd frontend && npm run test -- usePopularShelf PopularShelf`
Expected: PASS

- [ ] **Step 6: 커밋**

```bash
git add frontend/src/api/usePopularShelf.ts frontend/src/api/usePopularShelf.test.ts frontend/src/features/market/PopularShelfSection.tsx
git commit -m "feat(market): 많이 본 공연 구획을 더한다

5건 미만이면 구획을 그리지 않는다. 다른 목록으로 조용히 갈아타지 않는 이유는
출처와 제목이 탭마다 몰래 바뀌면 순위가 왜 사라졌는지 화면이 설명할 수 없고
로딩 중 제목이 한 번 튀기 때문이다. 이름을 인기 순위로 새로 만들지 않은 것은
SearchDiscovery가 이미 많이 본 공연으로 같은 데이터를 그리기 때문이다."
```

---

### Task 10: 방금 올라온 매물 구획

**Files:**
- Create: `frontend/src/features/market/RecentListingsSection.tsx`

**Interfaces:**
- Consumes: Task 7의 `loadRecentListings`, `features/market/shelf.ts`의 `useShelf`
- Produces: 홈에 꽂히는 구획 컴포넌트. `items`가 비면 `null`.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```tsx
it('등록 역순 목록과 더보기를 그린다', async () => {
  render(<MemoryRouter><RecentListingsSection load={fakeLoad} /></MemoryRouter>)
  expect(await screen.findByRole('heading', { name: '방금 올라온 매물' })).toBeInTheDocument()
  expect(screen.getAllByRole('link', { name: /티켓 보기|매물/ })).toHaveLength(5)
})

it('목록이 비면 구획을 그리지 않는다', async () => {
  const { container } = render(<MemoryRouter><RecentListingsSection load={emptyLoad} /></MemoryRouter>)
  await waitFor(() => expect(container).toBeEmptyDOMElement())
})
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd frontend && npm run test -- RecentListings`
Expected: FAIL

- [ ] **Step 3: 구현한다**

목록 부품은 `features/market/shelf.ts`의 `useShelf`를 쓴다 — 이미 "목록을 한 번 불러오는 상태 묶음"으로 만들어진 것이고 `AbortController`·StrictMode 처리가 들어 있다.

카드는 `ApiListingCard`의 세로 리스트 변형을 쓴다. 새 매물 카드를 만들지 않는다 — 매물 카드가 이미 넷이다. `createdAt`으로 `4분 전`을 그리는 상대 시각 포맷터는 기존 것이 있으면 재사용하고 없으면 이 파일에 둔다.

`load`를 프로퍼티로 받는 이유는 `HomeDutchSection`이 같은 방식이고 테스트가 목업을 주입할 수 있어서다.

- [ ] **Step 4: 테스트를 돌린다**

Run: `cd frontend && npm run test -- RecentListings`
Expected: PASS

- [ ] **Step 5: 커밋**

```bash
git add frontend/src/features/market/RecentListingsSection.tsx frontend/src/features/market/RecentListingsSection.test.tsx
git commit -m "feat(market): 방금 올라온 매물 구획을 더한다

카드는 ApiListingCard의 변형을 쓴다. 매물 카드가 이미 넷이라 다섯 번째를
만들지 않는다. 목록이 비면 구획을 그리지 않는다 — 홈에 없음을 네 번 적으면
서비스가 비어 보인다."
```

---

### Task 11: 홈을 네 구획으로 재구성한다

**Files:**
- Modify: `frontend/src/pages/MarketPage.tsx`
- Modify: `frontend/src/pages/MarketPage.test.tsx`
- Modify: `frontend/CLAUDE.md`

**Interfaces:**
- Consumes: Task 8·9·10의 구획들, 기존 `ApiLastcallHero`·`HomeDutchSection`
- Produces: 네 구획 홈. Task 12의 `/ranking`이 여기서 링크된다.

- [ ] **Step 1: 테스트를 먼저 고친다**

`MarketPage.test.tsx:25`의 `getByRole('region', { name: '지금 거래 가능한 공연' })` 헬퍼에 열 개 테스트가 매달려 있다. 새 구획 이름으로 바꾸고, 구획 넷이 각각 그려지는지와 하나가 실패해도 나머지가 살아 있는지를 확인한다.

```tsx
it('네 구획을 모두 그린다', async () => {
  renderHome()
  expect(await screen.findByRole('heading', { name: '임박 공연' })).toBeInTheDocument()
  expect(await screen.findByRole('heading', { name: '많이 본 공연' })).toBeInTheDocument()
  expect(await screen.findByRole('heading', { name: '가격이 내려가는 티켓' })).toBeInTheDocument()
  expect(await screen.findByRole('heading', { name: '방금 올라온 매물' })).toBeInTheDocument()
})

it('한 구획이 실패해도 나머지는 그린다', async () => {
  인기목록_실패로_세팅()
  renderHome()
  expect(await screen.findByText('많이 본 공연을 불러오지 못했어요.')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: '가격이 내려가는 티켓' })).toBeInTheDocument()
})
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd frontend && npm run test -- MarketPage`
Expected: FAIL

- [ ] **Step 3: 홈을 재구성한다**

```tsx
return (
  <div className="flex flex-col gap-8 md:gap-10">
    <h1 className="sr-only">마켓</h1>
    {USE_REAL_API ? <ApiLastcallHero /> : <LastcallHero tickets={tickets} />}
    <PopularShelfSection />
    <HomeDutchSection load={USE_REAL_API ? loadHomeDutch : homeDutchPreview} preview={!USE_REAL_API} ... />
    {USE_REAL_API && <RecentListingsSection load={loadRecentListings} />}
  </div>
)
```

목업 모드에는 최신 매물 목업이 없다. 챗봇이 같은 이유로 실제 API에서만 있는 선례를 따른다(`App.tsx`의 `/search/chat`). 목업을 새로 지어내지 않는다.

- [ ] **Step 4: 섹션 제목 크기를 통일한다**

`frontend/CLAUDE.md`는 `text-base font-extrabold`인데 기존 `MarketPage`·`PopularHero`는 `text-xl`이다. 둘 중 하나로 정하고 **코드나 문서 한쪽을 이 커밋에서 고친다.** 홈에 구획이 넷이 되면 제목이 넷이므로 `text-base`가 과하지 않다면 코드를 문서에 맞추는 쪽이 변경이 작다.

- [ ] **Step 5: `frontend/CLAUDE.md`를 고친다**

홈 구조 문단을 새 네 구획으로 고치고, 제목 크기 결론을 적고, `/ranking` 라우트를 추가한다(Task 12 이후 다시 손대지 않도록 여기서 같이 쓴다).

- [ ] **Step 6: 테스트와 빌드**

Run: `cd frontend && npm run test && npm run lint && npm run build`
Expected: PASS

- [ ] **Step 7: 실제 API로 눈으로 확인한다**

`.env`의 `VITE_USE_MOCK_API=false`로 `npm run dev` 후 390px와 1440px에서 네 구획을 모두 본다. 개발 DB의 `popular`가 3건이므로 많이 본 공연 구획이 안 보이는 것이 정상이다 — 보고 싶으면 `performance_view` 시드를 넣는다.

- [ ] **Step 8: 커밋**

```bash
git add frontend/src/pages/MarketPage.tsx frontend/src/pages/MarketPage.test.tsx frontend/CLAUDE.md
git commit -m "feat(market): 홈을 가로 구획 넷으로 바꾼다

히어로가 뷰포트를 통째로 먹어 자동인하가 스크롤 두 번 아래 있었다. 우리
서비스에만 있는 기능이 홈에서 가장 늦게 보였다. 구획을 임박 공연·많이 본
공연·가격이 내려가는 티켓·방금 올라온 매물 순으로 두고 각 구획은 맛보기
N건만 들고 나머지는 전용 화면으로 넘긴다.

세로로 깔 물량이 없다는 것도 이유다. 거래 가능한 공연은 백 단위고 장르 아홉
중 매물이 붙은 장르는 서넛이다."
```

---

### Task 12: `/ranking` 화면

**Files:**
- Create: `frontend/src/pages/RankingPage.tsx`, `RankingPage.test.tsx`
- Modify: `frontend/src/App.tsx`, `frontend/src/AppShell/AppShell.tsx` (`chromeByRoute`)

**Interfaces:**
- Consumes: Task 8의 `HomeShelf`, Task 9의 `usePopularShelf`, `usePerformanceGenres`
- Produces: `/ranking` 라우트

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```tsx
it('장르마다 한 구획씩 쌓는다', async () => {
  renderAt('/ranking')
  expect(await screen.findByRole('heading', { name: '뮤지컬' })).toBeInTheDocument()
  expect(await screen.findByRole('heading', { name: '대중음악' })).toBeInTheDocument()
})

it('백바로 나갈 길이 있다', async () => {
  renderAt('/ranking')
  expect(await screen.findByRole('button', { name: /뒤로/ })).toBeInTheDocument()
})
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd frontend && npm run test -- RankingPage`
Expected: FAIL

- [ ] **Step 3: 라우트와 크롬을 등록한다**

`App.tsx`의 `AppShell` 자식으로 라우트를 더하고, `AppShell.tsx`의 `chromeByRoute`에 줄을 넣는다. **표에 없으면 `defaultChrome`을 받는데 거기엔 백바가 없어서 모바일에서 화면 밖으로 나갈 길이 없다** — `/lastcall` 행의 주석이 같은 함정을 기록해 두었다.

```tsx
{ path: '/ranking', chrome: { backBar: { title: '많이 본 공연' }, wide: true, bottomNav: true, padBottom: 'pb-24' } },
```

- [ ] **Step 4: 페이지를 만든다**

`usePerformanceGenres`로 장르를 받아 장르마다 `HomeShelf` 하나씩 세로로 쌓는다. 구획 안의 목록은 홈과 같은 `usePopularShelf`를 쓰므로 5건 미만 장르는 자동으로 빠진다. 페이지의 h1은 `sr-only`다 — 백바가 보이는 제목을 이미 그린다. 페이지 안에 `max-w-*`를 두지 않는다.

- [ ] **Step 5: 홈에서 이 화면으로 연결한다**

Task 9의 `PopularShelfSection`이 `HomeShelf`에 `to="/ranking"`을 넘기게 한다.

- [ ] **Step 6: 테스트와 빌드**

Run: `cd frontend && npm run test && npm run lint && npm run build`
Expected: PASS

- [ ] **Step 7: 커밋**

```bash
git add frontend/src/pages/RankingPage.tsx frontend/src/pages/RankingPage.test.tsx frontend/src/App.tsx frontend/src/AppShell/AppShell.tsx frontend/src/features/market/PopularShelfSection.tsx
git commit -m "feat(market): 장르별 순위를 모아 보는 화면을 더한다

홈은 한 장르만 맛보기로 보여주고 전체보기가 여기로 온다. 홈에 장르 아홉을
세로로 펼치면 아래 구획이 한참 밀리는데, 그 레이아웃의 제자리가 이 화면이다.
chromeByRoute에 백바를 반드시 둔다 — 표에 없으면 defaultChrome을 받고
거기엔 백바가 없어 전체보기로 들어온 사람이 나갈 길을 잃는다."
```

---

## 마무리

- [ ] **전체 검증**

```bash
cd frontend && npm run test && npm run lint && npm run build
cd .. && python3 backend/tools/api-diff.py
for f in docs/requirements/*.md; do awk -F'|' -v F="$f" '$2 ~ /^ [A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ | $/,"",id); m[id]++ } $2 ~ /^ AC-[A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ AC-| $/,"",id); a[id]++ } END { d=0; for(i in m) if(!(i in a)) d++; for(i in a) if(!(i in m)) d++; printf "%-50s %d/%d mismatch=%d\n", F, length(m), length(a), d }' "$f"; done
grep -hoE '^### (GET|POST|PATCH|PUT|DELETE) /api/[^ ]*' docs/api/*.md | sort | uniq -d
grep -rnE 'TB[D]|TO[D]O|미[정]|추후 [결]정' docs/
```

백엔드 테스트는 `backend/CLAUDE.md` §1의 rsync + docker 명령으로 배포 서버에서 `cleanTest test`를 돌린다. 기준선은 724개 · 81개 클래스 · 실패 0이며, 이 계획은 여기에 테스트 클래스 하나와 케이스 여덟 개를 더한다.

- [ ] **MR**

제목은 `feat(market): 마켓 홈을 가로 구획으로 재구성한다 [S15P21B105-<번호>]`. 본문에 **테스트 결과를 직접 적는다** — CI가 도는 것과 리뷰어가 무엇이 검증됐는지 아는 것은 다르다. Swagger 확인 결과와 시연용 테스트 데이터도 함께 적는다.

승인은 작성자 외 1명 이상, `must:` 전부 해결, Squash 병합.
