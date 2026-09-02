# GETIT 프론트엔드

목업 데이터로 도는 React 프로토타입이다. 백엔드가 아직 없어 API를 호출하지 않는다. 붙일 때는 `docs/api/`의 계약을 따른다.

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


Vite + React + react-router + Tailwind v4. 상태는 `src/data/store.tsx`, 목업은 `src/data/mockData.ts`. 라우트 30개, 테스트 파일 16개.

```
src/AppShell/   앱 크롬 — 헤더·백바·하단 네비, 그리고 라우트→크롬 매핑
src/features/   도메인별 컴포넌트 (agents chat market my reverse sell ticket trade)
src/pages/      라우트 단위 페이지
```

**화면별 크롬은 `AppShell.tsx`의 `chromeByRoute` 한 곳에만 둔다.** 페이지 컴포넌트는 자기 헤더·하단탭을 모른다. 새 라우트를 추가하면 그 표에 한 줄 넣는다.

테스트는 소스 옆에 `*.test.tsx`로 둔다. 페이지를 추가하면 테스트도 같이 만든다.

아직 백엔드가 없어 API를 호출하지 않는다. 붙일 때는 `docs/api/`의 계약을 따른다.

### 공유 컴포넌트 — 새로 만들기 전에 먼저 찾는다

같은 컨트롤을 화면마다 다시 그리면 반드시 갈라진다. 실제로 검색창이 두 벌, 카테고리 탭이 두 벌, 빈 목록이 세 벌로 갈라져 있었다.

| 컴포넌트 | 쓰는 곳 | 메모 |
|---|---|---|
| `market/SearchField` | 마켓·검색 | 돋보기·지우기 버튼 포함 |
| `market/CategoryTabs` | 마켓·검색 | 전체/콘서트/뮤지컬 |
| `market/TicketTear` | 마켓·검색·MY 목록 | 매물 카드의 절취선 |
| `trade/TicketStub` | 거래 진행 | 주문 카드(가로 절취선) |
| `trade/EvidencePicker` | 분쟁 | 이미지·MP4 첨부 |
| `my/ui` (9개 export) | MY 4곳 + 마켓·검색·예약구매 | `EmptyNote` `DealCard` `Badge` `TabBar` `MenuGroup` `MenuItem` `HeartButton` `cardClass` `ClockIcon`. `my/` 아래 있지만 앱 전역이다 |

### 디자인 규칙

숫자는 전부 실측값이다. 바꾸려면 화면을 열어 확인하고 바꾼다.

**색 — filled primary는 `bg-ink` 하나다.** 초록은 accent 전용으로 배지·할인율·선택 상태·상태 pill에만 쓴다. `bg-green-deep`이 남은 4곳은 전부 버튼이 아니다(결제 카드 면, 예약 배너, 상태 pill, 체크 아이콘). 버튼에 초록을 새로 넣지 않는다.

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

**화면에 없는 기능을 문구로 약속하지 않는다.** 마켓 배너가 `구입가격 증빙 확인`을 광고하고 있었으나 `LIST-PRICE-004`는 "사전 검증 장치를 만들지 않는다"고 못박는다. UI 문구도 요구사항의 적용 대상이다.
