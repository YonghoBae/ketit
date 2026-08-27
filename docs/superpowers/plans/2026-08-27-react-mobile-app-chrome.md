# React 앱 모바일 크롬 복원 계획

**목표:** React 프로토타입의 768px 미만 레이아웃을 `getit.html` @ `bbe9b00`의 앱 레이아웃에 맞춘다.

**출처:** `bbe9b00:getit.html` (스크래치패드의 `getit-before.html`). 현재 `getit.html`은 데스크톱 전용으로 바뀌어 모바일 레이아웃이 없으므로 참조본이 될 수 없다.

**범위 밖 유지:** 데스크톱(≥768px) 레이아웃은 일절 바꾸지 않는다. 기존 50개 테스트는 모두 통과해야 한다.

## 결정

- 채팅·MY·판매·알림은 이번 이관 제외 화면이다. 탭과 헤더 버튼은 **동작하되 정직한 빈 상태**(“다음 단계에서 추가됩니다”)를 보여주는 스텁 라우트로 연결한다. 비활성 탭은 이유를 알 수 없고, 가짜 화면은 없는 기능을 있는 것처럼 보이게 한다.
- `/search`는 `MarketPage`를 그대로 렌더링하되 검색 입력에 autofocus를 준다. 컴포넌트를 새로 만들지 않는다 — 원본도 홈 검색창이 검색 화면으로 점프하는 구조였다.
- 카운트다운은 fixture 고정 문자열이다. 실제 타이머를 돌리지 않는다.

## 참조 좌표 (getit-before.html)

| 대상 | 줄 |
| --- | --- |
| `.nav` CSS (72px, 5열 그리드, 21px 아이콘, `.agent-mark`) | 406–462 |
| `.safe-strip` CSS | 587–612 |
| 홈 헤더 (GETIT + 판매 pill + 검색 + 알림) | 3703–3712 |
| 마감임박 섹션 | 3733–3755 |
| `공연 임박 매물` 섹션 제목 + `.products` | 3756–3845 |
| 하단 탭 마크업 (`navMarkup`) | 5936–5940 |
| SVG symbol 정의 (`search`,`bell`,`home`,`message`,`user`,`plus`,`clock`) | 5908–5925 |

---

## Task A — 앱 크롬 (헤더 · 하단 탭 · 스텁 라우트)

**Files**
- Create `frontend/src/AppShell/icons.tsx`
- Modify `frontend/src/AppShell/MobileHeader.tsx`
- Modify `frontend/src/AppShell/MobileBottomNav.tsx`
- Create `frontend/src/pages/StubPage.tsx`
- Modify `frontend/src/App.tsx`
- Create `frontend/src/AppShell/AppShell.test.tsx`

**요구사항**

1. `icons.tsx` — `getit-before.html:5908-5925`의 symbol path를 그대로 옮긴 인라인 SVG 컴포넌트: `HomeIcon`, `SearchIcon`, `MessageIcon`, `UserIcon`, `BellIcon`, `PlusIcon`. 21×21, `fill:none`, `stroke:currentColor`, `stroke-width:2`, round cap/join. `aria-hidden="true"` — 레이블은 텍스트가 담당한다.
2. `MobileBottomNav` — 5탭 `repeat(5,1fr)` 그리드, 높이 72px, 상단 1px `border-line`, 반투명 `bg-surface/95` + `backdrop-blur`. 탭: 홈 `/`, 검색 `/search`, 예약구매 `/agents`, 채팅 `/chat`, MY `/my`. 예약구매 탭만 아이콘 대신 `G` 워드마크(`text-green`, 활성 시 `text-ink`). 비활성 라벨은 `text-ink-secondary`(대비 기준), 활성은 `text-ink` + `font-extrabold`. 각 탭 최소 44px 터치 타겟.
3. `MobileHeader` — 좌측 `GETIT`, 우측에 `+ 판매` pill(`/sell`), 검색 아이콘 버튼(`/search`), 알림 아이콘 버튼(`/notifications`). 아이콘 버튼은 44×44 이상이고 각각 `aria-label`을 갖는다.
4. `StubPage` — `title`과 `note` props를 받아 제목 + 안내 문구를 렌더링하는 하나의 컴포넌트. 라우트 4개(`/chat` 채팅, `/my` MY, `/sell` 판매 등록, `/notifications` 알림)가 이것을 재사용한다. 각 안내 문구는 그 화면이 다음 단계 범위임을 명시한다.
5. `App.tsx` — 위 5개 라우트(`/search` 포함) 추가. `/search`는 `MarketPage`를 렌더링한다. 알 수 없는 경로의 `/` 리다이렉트는 유지.

**테스트** — 하단 탭 5개가 올바른 `href`를 갖는다; 각 스텁 라우트가 자기 제목을 렌더링한다; `/search`가 마켓 목록을 렌더링한다; 헤더 아이콘 버튼 3개가 접근 가능한 이름을 갖는다.

---

## Task B — 마켓 홈 모바일 밀도

**Files**
- Modify `frontend/src/features/market/TicketCard.tsx`
- Create `frontend/src/features/market/UrgentStrip.tsx`
- Modify `frontend/src/pages/MarketPage.tsx`
- Modify `frontend/src/data/mockData.ts`
- Modify `frontend/src/pages/MarketPage.test.tsx`

**요구사항**

1. `TicketCard` — 768px 미만에서 **가로형**: 포스터 왼쪽 고정 폭(약 84px, `aspect-[8/11]`, `width`/`height` 유지), 정보 오른쪽 세로 스택. `md` 이상에서는 현재의 세로형 카드와 4열 그리드를 **그대로** 유지한다. 한 화면(844px)에 카드 4장 이상이 들어와야 한다.
2. `UrgentStrip` — `getit.html:3733-3755`의 마감임박 섹션. 섹션 헤더(`마감임박` + 우측 `가격이 곧 움직여요`)와 나란한 미니 카드 2장. 각 카드는 작은 포스터, 레이블(`양도 마감` / `다음 인하까지`), 강조 값, 공연명·가격 한 줄. 값은 fixture 고정 문자열이며 타이머를 돌리지 않는다.
3. `mockData.ts` — `UrgentStrip`이 쓸 fixture를 추가한다. 값은 원본에서 그대로: 지킬앤하이드 `양도 마감 / 8/25 12:00 / 148,000원`, 웃는 남자 `다음 인하까지 / 00:42:16 / 174,000원`. 티켓 fixture는 건드리지 않는다.
4. `MarketPage` — 신뢰 배너를 카드로 승격(제목 `모든 매물이 정가 이하 · 수수료 포함` + 본문 `구입가격 증빙을 확인한 매물만 등록돼요. 결제 총액이 정가를 넘지 않아요.` + shield 아이콘, `bg-green-soft`). 카테고리 칩을 낱개 칩에서 **세그먼트 컨트롤**로(하나의 `bg-soft` 트랙 안에 균등 분할, 활성 칸만 `bg-surface` + `shadow-sm` + `font-bold`). `UrgentStrip`을 배너 아래·목록 위에 배치. 목록 위에 `공연 임박 매물` 섹션 제목 추가. `/search`에서 렌더링될 때는 검색 입력에 autofocus.
5. 세그먼트 컨트롤의 활성 상태는 **색 외의 채널**로도 구분돼야 한다(`aria-pressed` + 굵기/배경). 기존 테스트가 의존하는 `aria-pressed`와 체크 표시 중 하나는 유지한다.

**테스트** — 기존 카테고리·검색 테스트 전부 통과 유지; 마감임박 섹션이 두 값을 렌더링한다; `공연 임박 매물` 제목이 존재한다; 배너 본문이 렌더링된다.

---

## 공통 제약

- `frontend/`만 수정. 저장소 루트 `getit.html`·`assets/`·`docs/` 금지.
- 토큰은 `frontend/src/index.css`의 `@theme`만 사용. 새 토큰 금지, raw hex 금지(기존 `accent-[#0ea668]` 예외).
- 새 의존성 금지. UI 라이브러리 금지.
- 모든 텍스트/배경 대비 4.5:1 이상 유지.
- 데스크톱(≥768px) 렌더링 결과가 바뀌면 안 된다.
- 390px에서 가로 스크롤 0을 유지한다.
- 전체 스위트 통과 + `npm run build` + `npm run lint`.
