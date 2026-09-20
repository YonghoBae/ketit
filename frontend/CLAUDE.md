# KETIT 프론트엔드

## 현재 디자인 기준 (2026-09-02, #62)

`design/prototype_04_lastcall.html`이 사용자 승인 시안이다. 기존 getit.html보다 이 파일을 우선한다. 기능 계약은 계속 docs/requirements와 docs/api를 따른다. 공통 UI 사용법과 후속 담당 범위는 `design/README.md`에 있다. 홈 본문은 #91, 라스트콜 달력은 #92, 홈 더치 목록은 #93에서 구현한다.

`features/common/Button`, `TextField`, `Modal`을 재사용한다. 비동기 상태는 기존 `AsyncState`, 빈 상태는 `my/ui`의 `EmptyNote`를 사용한다. 메뉴·브랜드·푸터는 AppShell 소유다.

React 프로토타입이다. `src/api/`에 실제 백엔드를 호출하는 클라이언트가 있고, 목업과 실제 호출은 `src/config/runtime.ts`의 `USE_MOCK_API` 스위치(`VITE_USE_MOCK_API` 환경 변수, 테스트는 항상 목업)가 가른다. 배포본은 `VITE_USE_MOCK_API=false`로 실제 API를 호출한다. 계약은 `docs/api/`가 정본이다.

리포 전체 공통 규칙(요구사항 ID·상태 어휘·HTTP 오류 규약·문서 검증·브랜치·커밋)은 루트 `CLAUDE.md`에 있다. 여기 있는 것은 프론트엔드에만 해당한다.

## 명령어

```bash
cd frontend
npm run dev        # Vite 개발 서버
npm run test       # vitest (jsdom + testing-library)
npm run lint       # oxlint
npm run build      # tsc -b && vite build
```

## 구조와 규칙


Vite + React 19 + react-router + Tailwind v4. 상태는 `src/data/store.tsx`, 목업은 `src/data/mockData.ts`. 라우트 54개, 테스트 파일 79개(2026-09-19).

```
src/AppShell/   앱 크롬 — 헤더·백바·하단 네비·AI FAB, 그리고 라우트→크롬 매핑
src/auth/       AuthProvider와 RequireAuth. 로그인이 필요한 라우트는 RequireAuth가 감싼다
src/api/        실제 백엔드 클라이언트와 조회 훅
src/config/     runtime.ts — 목업/실제 스위치
src/data/       전역 스토어와 목업 데이터
src/features/   도메인별 컴포넌트 (아래 19개)
src/pages/      라우트 단위 페이지
src/payments/   토스 위젯 연동과 결제 시도 대조. 계약은 payments/README.md
src/test/       vitest setup
public/sw.js    웹 푸시 서비스워커
```

`features/`는 `account admin-disputes agents chat common disputes home-dutch market my notifications offers points profile reverse reviews search sell ticket trade`다. **`README.md`가 있는 기능은 그게 그 기능의 지침이다** — `admin-disputes` `chat` `home-dutch` `offers` `points` `profile` `reviews`, 그리고 `common/MOBILE_UI.md`·`common/FileAttachment.md`.

**daisyUI 5를 쓰지만 `dock` 하나만 켜 두었다.** 하단 탭의 고정 위치·safe-area 높이·균등 분배·활성 밑줄이 그 컴포넌트 CSS에 있다. 기본 테마는 끄고 색은 `index.css`에서 daisyUI 변수에 우리 토큰을 연결했다 — 전체를 켜면 쓰지 않는 CSS가 78kB 들어온다.

**`public/sw.js`는 빌드를 거치지 않는다.** Vite가 `public/`을 그대로 복사하므로 TypeScript도 import도 쓸 수 없다 — 브라우저가 바로 실행하는 평범한 JS여야 한다. 서비스워커는 자기 URL 아래만 제어하므로 위치도 루트(`/sw.js`)여야 한다.

**화면별 크롬은 `AppShell.tsx`의 `chromeByRoute` 한 곳에만 둔다.** 페이지 컴포넌트는 자기 헤더·하단탭을 모른다. 새 라우트를 추가하면 그 표에 한 줄 넣는다. **데스크톱 본문 폭도 그 표가 정한다.** 값은 둘뿐이다 — `wide: true`면 1200px, 아니면 `max-w-3xl`(768px). 페이지 안에 `max-w-*`를 두지 않는다. 예전엔 페이지마다 640~896으로 여덟 가지가 있었고 푸터(1200)와 정렬선이 어긋났다.

주의: **표에 없는 라우트는 `defaultChrome`을 받고 그건 `wide: true`다.** 읽기·폼 화면을 새로 만들면서 표에 줄을 넣지 않으면 1200px로 나온다. `Chrome.wide`의 JSDoc은 아직 "기본은 `max-w-3xl`"이라고 적혀 있는데 코드와 어긋난다 — 고칠 때 이 문단도 같이 고친다.

**푸터는 데스크톱 전용이다**(2026-09-19 결정). 모바일에서는 푸터의 세 링크가 헤더 돋보기·하단 탭·헤더 종과 그대로 겹치고, 원본 시안에도 푸터가 없다. `AppShell`이 `md:` 아래에서 숨기되 바깥 여백은 남긴다 — 그 여백이 하단 고정 탭과 마지막 콘텐츠의 간격이라 같이 지우면 콘텐츠가 탭 밑으로 들어간다.

**눈에 보이는 화면 제목은 `BackBar` 하나다.** 모바일은 52px 백바, 데스크톱은 같은 노드가 본문 폭의 제목 행(뒤로·제목·우측 액션)이 된다. 백바가 있는 화면의 h1은 `sr-only`로 둔다 — 보이게 두면 제목이 두 번 찍힌다. `useBackBarTitle`로 덮어쓴 제목(`판매 내역 (3)`)도 데스크톱에 그대로 나온다.

**`DealCard` 목록은 데스크톱에서 두 열이다**(`md:grid-cols-2`). 한 줄 카드를 768px로 늘리면 가운데가 빈다. 카드 폭이 모바일 설계 폭(약 370px)과 같게 유지된다. 단 `AppShell` 라우트 바깥에 둔 화면(`/login` `/signup` `/password-reset`)은 예외다 — `AppShell`이 아예 렌더되지 않아 `chromeFor`의 `matchPath`가 그 경로에 닿지 않으므로, 줄을 넣어도 죽은 설정이다. 그 화면들은 자기 레이아웃을 직접 그린다.

테스트는 소스 옆에 `*.test.tsx`로 둔다. 페이지를 추가하면 테스트도 같이 만든다.

백엔드 호출 여부는 화면마다 정해져 있지 않고 `src/config/runtime.ts`의 전역 스위치 하나가 가른다. 새 화면을 실제 API에 붙일 때는 `src/api/`에 클라이언트를 추가하고 `docs/api/`의 계약을 따른다.

### 화면 위계와 진입점 — 추측하지 않는다

**어느 화면이 주 기능이고 어디로 들어가는지는 제품 결정이다.** 코드에서 읽어낼 수 없고, 관례로 채워서도 안 된다("커머스 앱은 검색이 탭에 있다" 같은 일반론으로 정하지 않는다). 아래 표가 정본이며, 바꾸려면 먼저 물어서 결정을 받는다.

2026-09-18~19에 모바일 네비게이션을 개편했다(S15P21B105-152·172·173). 아래가 지금 상태다.

| 화면 | 모바일 | 데스크톱 |
|---|---|---|
| 홈(마켓) `/` | 하단 탭 1 | 헤더 `마켓` · 브랜드 로고 |
| 자동구매 `/agents` | 하단 탭 2 | 헤더 `자동구매` |
| **판매** `/sell` | **하단 탭 3 (가운데)** — 가장 중요한 생성 행동 | 헤더 우측 `+ 판매` 버튼 |
| 채팅 `/chat` | 하단 탭 4 | 헤더 `채팅` |
| 마이 `/my` | 하단 탭 5 | 헤더 사람 아이콘 |
| **챗봇** `/search/chat` | **탭이 아니라 FAB다**(`AiChatbotFab`, 하단 탭 위 우측 `AI` 원형 버튼. 입력 중에는 숨는다) | FAB는 `md:hidden` — 데스크톱 진입점은 검색 화면뿐이다 |
| 라스트콜 `/lastcall` | 탭이 아니다. 헤더 달력 아이콘 · 홈 본문 | 헤더 `라스트콜 달력` |
| 검색 `/search` | 헤더 돋보기 | 헤더 `검색` · 헤더 검색창(xl 이상) · 푸터 · 공연 상세의 `이 공연 티켓 찾기` · 챗봇 화면 |
| 알림 `/notifications` | 헤더 종 | 헤더 종 |

**하단 탭 다섯은 전부 `icons.tsx`의 SVG다.** 브랜드 `K` 글자를 탭에 쓰지 않는다 — 그 자리는 이제 판매다. 챗봇 FAB만 글자(`AI`)를 쓴다.

**`/agents` 화면에서는 FAB 줄이 둘이 된다** — 좌측 `AI`, 우측 `+ 자동구매`. 그 라우트에서만 그렇다.

**모바일 헤더의 라스트콜 링크는 `/?lastcall=1&view=calendar#lastcall`이다.** `App.tsx`의 `MarketEntry`가 그 쿼리를 보고 `/lastcall?view=calendar`로 리다이렉트한다 — 옛 홈 통합 시절 링크를 살려 둔 것이다. 새로 링크를 만들 때는 `/lastcall`을 직접 쓴다.

**검색과 챗봇은 별개 화면이다.** 한쪽을 다른 쪽으로 대체하거나 같은 경로에 두지 않는다. 계약도 이미 갈라져 있다 — 검색은 `GET /api/search/listings`(`SRCH-FLT-*`), 챗봇은 `POST /api/search/chat`(`SRCH-BOT-*`)이다. 검색 화면은 문장 해석을 요청하지 않는다.

- **검색** 조건을 아는 사람이 직접 고르는 화면. 필터가 전부이고 값마다 건수를 보여준다
- **챗봇** 조건을 모르는 사람이 문장으로 묻는 화면. 첫 턴만 모델을 부르고 이후 턴은 검색과 같은 API를 쓴다. **실제 API 모드에서만 라우트가 열린다** — 목업에는 대화 응답을 만들 근거가 없다

### 공유 컴포넌트 — 새로 만들기 전에 먼저 찾는다

같은 컨트롤을 화면마다 다시 그리면 반드시 갈라진다. 실제로 검색창이 두 벌, 카테고리 탭이 두 벌, 빈 목록이 세 벌로 갈라져 있었다.

| 컴포넌트 | 쓰는 곳 | 메모 |
|---|---|---|
| `market/SearchField` | 검색·판매 등록 | 돋보기·지우기 버튼 포함 |
| `market/GenreChips` | 마켓 홈·검색(실제 API) | 적재된 장르를 건수와 함께 그린다. **장르 값을 화면에 적지 않는다** — 정하는 곳은 KOPIS다(`PERF-BROWSE-003`·`SRCH-FLT-010`). 세는 축은 화면마다 다르다: 마켓 홈은 공연 수(`GET /api/performances/genres`), 검색은 매물 수(`GET /api/search/filter-options`). 같은 장르에 두 숫자가 다른 것이 정상이며 각 목록의 실제 길이와 맞는다. 칩 순서는 건수 많은 순으로 고정이며 선택과 무관하다 — 고른 칩을 맨 앞으로 끌어오면 누를 때마다 줄 전체가 튄다 |
| `market/CategoryTabs` | 목업 미리보기 전용 | 전체/콘서트/뮤지컬. **목업 데이터의 카테고리 체계**이며 실제 API 화면은 쓰지 않는다. 예전에는 마켓 홈이 이 탭으로 걸러서 `콘서트`·`뮤지컬` 탭이 언제나 빈 목록이었다(S15P21B105-138) |
| `market/TicketTear` | 마켓·검색·MY 목록 | 매물 카드의 절취선 |
| `market/PerformanceCard` | 마켓 | 공연 한 건. 매물 건수·최저가·더치 배지. 목록의 단위가 매물이 아니라 공연이다 |
| `market/PerformanceListings` | 공연 상세 | 그 공연의 매물 목록. 선별·정렬은 서버가 검색과 같은 술어로 한다 |
| `trade/TicketStub` | 거래 진행 | 주문 카드(가로 절취선) |
| `trade/EvidencePicker` | 분쟁 | 이미지·MP4 첨부 |
| `my/ui` (값 11개 + 타입 2개) | MY 4곳 + 마켓·검색·자동구매 | `EmptyNote` `DealCard` `Badge` `StatusPill` `CardFace` `TabBar` `MenuGroup` `MenuItem` `HeartButton` `BackendPendingButton` `cardClass`. `my/` 아래 있지만 앱 전역이다. 아이콘은 `AppShell/icons.tsx`에 둔다 — 여기 있던 `ClockIcon`은 아무도 쓰지 않았고 굵기도 공용 규칙(stroke 2)과 달랐다 |
| `profile/Avatar` | 마이 홈 · 공개 프로필 · 채팅 목록 | 회원을 가리키는 원형 표시. 사진이 있으면 사진, 없으면 닉네임 첫 글자다(`ACC-PROF-006`). 크기는 `sm`(채팅) `md`(나머지) 둘. 장식이라 `aria-hidden` — 바로 옆에 닉네임이 글자로 있어 여기까지 읽히면 이름이 두 번 들린다. 세 화면이 각자 원을 그려 크기·배경·이니셜 계산이 갈려 있던 것을 합친 것이다 |

### 판매 등록은 단계형이다

`features/sell/ListingEditor`는 한 화면에 질문 하나 — 공연·회차 → 좌석 → 가격·전달 → 확인. 2026-09-18 사용자 결정(후보 A, 티켓베이식). 예전 여섯 섹션 한 페이지는 비활성 폼을 미리 펼쳐 놓아 글이 본문을 덮었고, 회차는 `mm/dd/yyyy` 자유 입력, 자동인하는 드롭다운 두 번째 옵션에 숨어 있었다.

원칙: **타이핑은 좌석 번호와 가격만.** 공연은 입력하는 대로 카드로 뜨고(포스터·장르·공연장·기간), 회차·등급·좌석 형태·전달 방법은 칩과 타일로 고른다. 좌석 번호 칸은 매수만큼 생긴다. 자동인하는 일반 판매와 나란한 타일이고 결과를 문장과 막대로 미리 보여준다(`sellControls.tsx`). 검증·페이로드·OCR 적용 규칙은 `listingForm.ts`·`ocrSuggestions.ts` 그대로다 — 서버 필수 필드(`docs/api/listing-api.md` POST /api/listings)는 하나도 빠지지 않았다. 수정 화면은 2단계부터 시작하고, 판매 완료 매물은 설명만 있는 4단계만 보인다.

### 전달 어휘와 설명문 — 배송 없음, 글은 최소

**배송은 제공하지 않는다**(2026-09-18 결정). 티켓 전달은 당사자가 알아서 한다 — 화면 선택지는 `모바일 PIN`·`현장 전달`·`직접 협의` 셋이고 `배송`·`공식 양도`·`실물 배송`을 화면에 새로 쓰지 않는다. API enum `SHIPPING`은 옛 데이터를 읽기 위해 남아 있을 뿐이며, 배송비 0원 줄은 그리지 않는다.

**설명문은 마지막 수단이다.** 화면이 글 없이 이해되지 않으면 그건 UI 문제다 — 문구를 늘리지 말고 컨트롤을 고친다. 한 화면에 보조 설명은 한 줄을 넘기지 않고, 이미 표에 있는 값(수수료 0원 등)을 문장으로 다시 말하지 않는다. `text-xs text-ink-secondary` 단락을 추가하려 할 때 먼저 "이 말을 지우면 사용자가 뭘 잘못하게 되나"를 답한다.

### 기능 이름 — 화면에는 둘만 쓴다

**공연명 표시:** 제목과 공연장을 함께 그리는 곳은 `market/performanceTitle`을 사용한다. 제목 끝의 `[공연장]`이 공연장명과 정확히 같을 때만 숨기며, 백필 전 `시설명 (시설명)`도 비교한다. 다른 홀명·지역·앵콜 표시는 보존한다. 공연장명 검색이 원본 제목을 사용하므로 API·저장값·검색용 제목은 변경하지 않는다.

| 화면 문구 | 가리키는 것 | 쓰지 않는 말 |
|---|---|---|
| **자동구매** | 조건 기반 자동결제(요구사항 `AP-*`, 하단 탭). 매물 하나만 감시하는 목표가 예약도 자동구매다 | 예약구매 · 예약 구매 · 목표가 예약 |
| **자동인하** | 시간에 따라 가격이 단계적으로 내려가는 매물 방식(enum `DUTCH`) | 역경매 · 더치옥션 · `DUTCH` 배지 |

2026-09-17 결정. 감사에서 같은 기능이 네 이름으로 불렸고, `역경매`는 구매자가 조건을 올려 판매자가 경쟁하는 다른 방식이라 뜻도 틀렸다. enum 값·라우트(`/reverse`)·요구사항 ID는 그대로다 — 바꾸는 건 사용자에게 보이는 글자만이다.

### 디자인 규칙

숫자는 전부 실측값이다. 바꾸려면 화면을 열어 확인하고 바꾼다.

**색 — 기본 행동은 검정, 시안의 강조 행동은 초록이다.** 공통 Button의 primary/accent/secondary를 사용한다. 각 화면에서 버튼 색을 새로 정의하지 않는다. 보조 텍스트는 접근성을 위해 원본보다 어두운 토큰을 사용한다.

**타이포 — 4층.** 섹션 제목이 카드 가격보다 작으면 제목이 아니다.

```
섹션 제목  text-base font-extrabold
카드 제목  text-base font-bold
카드 가격  text-lg   font-bold     ← 커머스 목록에서 가장 큰 글자
보조       text-xs                 (날짜·좌석·정가·배송)
```

마켓·검색·MY 카드 3종이 같은 값을 쓴다. 한 곳만 바꾸면 어긋난다.

**전역 규칙은 `index.css`의 `@layer base` 안에 둔다.** 밖에 두면 Tailwind v4에서 명시도와 무관하게 모든 유틸리티를 이겨 컴포넌트가 덮어쓸 수 없다. 지금 들어 있는 것: `:active` 눌림, `:focus-visible` 링, `tabular-nums`.

**모바일 규격.** 기준 폭 393(iPhone 14 Pro), 하한 360(안드로이드). 높이는 브라우저 크롬에 따라 변하니 기준값을 두지 않는다 — 첫 화면 검증은 실제로 재서 한다. 하단 고정 요소는 `pb-[max(기존값,env(safe-area-inset-bottom))]`을 쓴다. `index.html`의 `viewport-fit=cover`가 없으면 그 값이 항상 0이다.

**티켓 형태는 절취선 지름과 목록 간격의 관계로 성립한다.** 노치 16px < 카드 간격 24px. 간격을 줄이면 이웃 카드의 노치와 붙어 모래시계가 된다.

**마켓 목록의 단위는 매물이 아니라 공연이다**(`PERF-BROWSE-001`). 같은 공연의 매물이 카드 열 장으로 늘어서면 목록이 읽히지 않는다. 공연 카드 한 장으로 접고 실제 매물은 `/performances/:id`에서 연다(`PERF-BROWSE-002`). 조건을 걸어 매물을 직접 고르는 경로는 `/search`가 그대로 맡는다 — 공연은 검색 필터 항목이 아니라 진입점이라 `GET /api/search/listings`에 `performanceId`를 붙이지 않는다(`SRCH-FLT-001`).

**공연 카드에 더치 금액을 적지 않는다.** 더치 현재가는 조회 시각의 함수라(`SRCH-FLT-003`) 목록을 다시 그릴 때마다 값이 달라진다. 최저가는 일반매물만 보고 더치는 건수 배지로만 싣는다. 그래서 매물 건수가 1 이상인데 최저가가 없는 카드는 정상이다 — 그 공연에 더치만 있다는 뜻이다.

**`/performances/:id`는 id 모양으로 두 구현을 가른다**(`PerformanceDetailRoute`). 숫자면 실제 API 화면, 아니면 목업 화면이다. 목업에는 공연 축이 없어 티켓 id를 슬러그로 쓴다(`data/performances.ts`). 전역 스위치가 아니라 id 모양으로 가르는 이유는, 목업 모드에서도 숫자 id로 API 화면을 띄워 계약을 확인하는 테스트가 있기 때문이다.

**화면에 없는 기능을 문구로 약속하지 않는다.** 마켓 배너가 `구입가격 증빙 확인`을 광고하고 있었으나 `LIST-PRICE-004`는 "사전 검증 장치를 만들지 않는다"고 못박는다. UI 문구도 요구사항의 적용 대상이다.
