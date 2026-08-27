# GETIT React 프론트엔드 프로토타입 설계

- 작성일: 2026-08-27
- 파생 원본: `docs/superpowers/specs/2026-08-25-getit-design.md`, `docs/requirements/*`
- 화면 참조본: `getit.html` (삭제하지 않고 카피·상태·에셋의 참조본으로 유지)

## 목표

백엔드 없이도 GETIT의 핵심 티켓 거래 흐름을 탐색하고 클릭해 볼 수 있는 반응형 React 프로토타입을 만든다.

## 프로젝트 위치

React 앱은 `frontend/` 아래에 만든다. `getit.html`과 `assets/`는 저장소 루트에 그대로 두고, 프로토타입은 필요한 포스터 SVG를 `frontend/public/assets/`로 복사해 쓴다. 심볼릭 링크나 빌드 설정으로 루트를 참조하지 않는다 — 복사 5개가 더 짧다.

| 항목 | 값 |
| --- | --- |
| 패키지 매니저 | npm |
| 개발 | `npm run dev` |
| 빌드 | `npm run build` (`tsc -b && vite build`) |
| 린트 | `npm run lint` |
| 테스트 | `npm test` (Vitest + React Testing Library + jsdom) |

## 범위

첫 이관은 아래 네 흐름으로 제한한다.

1. 티켓 마켓 홈과 검색
2. 티켓 상세와 구매 시작
3. 예약구매 목록과 조건 생성
4. 거래 상태와 에스크로 구매확정

### 흐름 경계 (모호함 제거)

- **검색은 별도 화면을 만들지 않는다.** 마켓 홈 상단 검색 입력이 `/?q=...`로 URL을 갱신하고 같은 목록을 필터링한다. `getit.html`의 `search` 화면(AI 필터)은 이번 범위 밖이다.
- **결제 화면을 만들지 않는다.** 티켓 상세의 구매 CTA는 로컬 주문을 `PAID`로 생성하고 곧바로 `/trade/:orderId`로 이동한다. `getit.html`의 `payment` 화면은 이번 범위 밖이다.
- **더치옥션 가격은 정적이다.** 목록 카드의 "실시간 인하 중" 배지와 현재가는 fixture의 고정값으로 표시하고, 하락 틱을 시뮬레이션하지 않는다. 전용 더치옥션 화면은 원본 HTML에도 없다.
- **`trade`와 `escrow`는 한 라우트로 합친다.** 원본 HTML은 두 화면이지만 같은 주문의 진행 상태와 에스크로 타임라인이므로 `/trade/:orderId` 한 화면이 둘을 모두 담는다.

## 화면 매핑

`getit.html`의 `data-screen` 31개 중 이번에 이관하는 것과 제외하는 것을 모두 명시한다. 제외 화면은 동일한 앱 셸과 UI 토큰을 재사용해 다음 단계에서 추가한다.

### 이관

| `data-screen` | 라우트 | 비고 |
| --- | --- | --- |
| `home` | `/` | 카테고리·긴급 매물·티켓 목록, `?q=` 필터 |
| `detail` | `/tickets/:ticketId` | 회차·좌석·가격·안전결제 안내 |
| `agent-home` | `/agents` | 예약구매 조건 목록 |
| `agent-active` | `/agents` | 조건 카드의 가동/일시정지 상태로 흡수 |
| `agent-form-create` | `/agents/new` | 조건 입력 폼 |
| `agent-review` | `/agents/new` | 폼 하단 확인 요약으로 흡수 |
| `trade` | `/trade/:orderId` | 거래 진행 |
| `escrow` | `/trade/:orderId` | 에스크로 타임라인으로 흡수 |

### 제외

없음. 원본 `getit.html`의 `data-screen` 31개를 전부 이관한다.

> 2026-08-27 개정: 최초 스펙은 23개 화면을 제외했다. 전체 이관으로 범위를 넓혔다. 아래 표는 2차 이관분이다.

| `data-screen` | 라우트 | 비고 |
| --- | --- | --- |
| `search` | `/search` | 검색 전용 화면 (현재는 마켓 홈 재사용) |
| `payment` | `/checkout/:ticketId` | 안전결제 확인 단계 |
| `chat-list` | `/chat` | 채팅 목록 |
| `chat-room` | `/chat/:threadId` | 1:1 거래 채팅 · 가격제안 |
| `agent-chat` | `/agents/:agentId/chat` | 조건 정리 대화 |
| `agent-chat-new` | `/agents/new/chat` | 대화로 조건 설정 |
| `agent-match` | `/agents/:agentId/match` | 매칭 완료 |
| `sell-create` | `/sell` | 판매 등록 |
| `reverse-setup` | `/reverse/new` | 역경매 목표가 설정 |
| `reverse-agent` | `/reverse/:id` | 역경매 예약 상태 |
| `reverse-detail` | `/reverse/listings/:id` | 역경매 매물 상세 |
| `dispute` | `/trade/:orderId/dispute` | 분쟁 접수 |
| `seller-auction` | `/my` | 판매자 프로필 · MY 홈 |
| `profile-edit` | `/my/profile` | 프로필 관리 |
| `wishlist` | `/my/wishlist` | 관심 티켓 |
| `recent-viewed` | `/my/recent` | 최근 본 티켓 |
| `reviews-list` | `/my/reviews` | 신뢰 등급 · 거래 후기 |
| `purchase-history` | `/my/purchases` | 구매 내역 |
| `sales-history` | `/my/sales` | 판매 내역 |
| `address-manage` | `/my/addresses` | 주소록 관리 |
| `payment-methods` | `/my/payments` | 결제 수단 · 정산 계좌 |
| `notification-settings` | `/my/notifications` | 알림 설정 |
| `support-center` | `/my/support` | 고객센터 · FAQ |

## 용어

문서와 코드가 흔들리지 않도록 한 쌍으로 고정한다.

- **UI 카피는 "예약구매"** — 화면에 보이는 모든 문구. `getit.html`의 현행 카피를 따른다.
- **코드·라우트·타입은 `agent`** — `/agents`, `AgentCard`, `Agent` 타입. 요구사항 문서(`automatic-purchase-requirements.md`)의 도메인 용어 "자동구매"에 대응한다.

"자동구매"라는 표현은 요구사항 문서를 인용할 때만 쓴다.

## 기술 선택

- React + Vite + TypeScript
- Tailwind CSS
- React Router: 화면 전환과 URL 상태
- 로컬 TypeScript fixture: 공연, 매물, 예약구매 조건, 주문 상태

**UI 라이브러리를 미리 설치하지 않는다.** 도메인 UI(카드·타임라인·가격 분해)는 직접 만들고, 접근성 구현이 실제로 부담이 되는 컴포넌트가 나타나는 시점에 그 하나만 `npx shadcn add`로 추가한다. 이번 범위의 다섯 화면에는 모달도 탭도 없다.

## 디자인 토큰

**`getit.html`의 `:root` 블록이 토큰 정본이다.** 값을 스펙에 재기술하지 않고, 그대로 Tailwind theme으로 옮긴다.

- 중립: `--ink`, `--ink-secondary`, `--muted`, `--muted2`, `--line`, `--line-subtle`, `--soft`, `--surface`, `--page`
- accent(녹색 4단계): `--green`, `--green-deep`, `--green-soft`, `--green-line`
- 긴급/더치 배지(주황): `--orange`, `--orange-soft`
- 반경: `--radius-sm` 8, `--radius-md` 14, `--radius-lg` 20, `--radius-pill` 999
- 그림자: `--shadow-sm/md/lg`
- 이징: `--ease-out`, `--ease-spring`

폰트는 Pretendard 우선, 시스템 폰트 폴백으로 원본과 동일하게 둔다.

## 정보 구조와 라우트

| 경로 | 화면 | 목적 |
| --- | --- | --- |
| `/` | 마켓 홈 | 카테고리, 긴급 매물, 티켓 목록 탐색, `?q=` 검색 필터 |
| `/tickets/:ticketId` | 티켓 상세 | 공연·좌석·가격·안전결제 정보 확인, 구매 시작 |
| `/agents` | 예약구매 | 저장된 조건 조회, 새 조건 생성 진입 |
| `/agents/new` | 예약구매 생성 | 조건 입력, 로컬 상태에 추가 |
| `/trade/:orderId` | 거래·에스크로 | 전달 상태 확인, 구매확정 처리 |

알 수 없는 경로는 `/`로 리다이렉트한다.

## 컴포넌트 경계

```text
frontend/src/
├─ App.tsx
├─ AppShell/
│  ├─ DesktopHeader
│  ├─ MobileHeader
│  └─ MobileBottomNav
├─ pages/
│  ├─ MarketPage
│  ├─ TicketDetailPage
│  ├─ AgentListPage
│  ├─ AgentCreatePage
│  └─ TradePage
├─ features/
│  ├─ market/TicketCard
│  ├─ ticket/PriceBreakdown
│  ├─ agents/AgentCard, AgentForm
│  └─ trade/EscrowTimeline
└─ data/mockData.ts
```

`AppShell`은 브레이크포인트에 따라 데스크톱 GNB 또는 모바일 헤더·하단 탭을 명시적으로 전환한다. 페이지는 폭 제한과 여백만 소유하며, 카드·폼·상태 표시는 각 feature가 소유한다.

## 데이터 경계

`data/mockData.ts`가 유일한 데이터 진입점이다. 페이지와 feature는 이 모듈이 내보내는 함수만 호출하고 fixture 배열을 직접 import 하지 않는다. **이후 실제 API를 붙일 때 이 모듈 하나만 API 클라이언트로 교체하면 되도록 유지한다.**

주문 상태는 `escrow-order-requirements.md` §5의 상태머신을 그대로 쓴다.

```
PAID | TICKET_SENT | CONFIRMED | DISPUTED | REFUND_PENDING | CANCELLED | REFUNDED
```

프로토타입이 실제로 만드는 전이는 두 개다.

- 구매 CTA → 주문 생성(`PAID`)
- 구매확정 CTA → `PAID` 또는 `TICKET_SENT` → `CONFIRMED` (ESCROW-STATE-002)

나머지 상태는 타입에 존재하되 fixture 표시용이며, 프로토타입에서 전이를 만들지 않는다.

## 반응형 규칙

- 768px 미만: 한 열, 모바일 헤더와 고정 하단 탭, 터치 가능한 44px 이상 컨트롤
- 768px 이상: 데스크톱 GNB, 중앙 최대 폭 1200px 컨테이너
- 티켓 상세: 모바일 한 열, 데스크톱에서는 포스터 열과 상세 열의 2열 Grid
- 카드 목록: 모바일 1열, 태블릿 2열, 데스크톱 4열

기존 HTML의 절대 배치 기반 `.stage`·`.screen` 구조를 사용하지 않는다. 라우트별 일반 문서 흐름과 CSS Grid를 사용한다.

## 상태와 상호작용

- 모든 데이터는 `mockData.ts`의 결정적 fixture에서 시작한다.
- 예약구매 조건 생성은 브라우저 세션 내 상태에 새 카드를 추가한다.
- 구매확정은 로컬 주문 상태를 `CONFIRMED`로 바꾸고 에스크로 타임라인과 CTA를 갱신한다.
- 세션 상태는 새로고침하면 fixture 초기값으로 돌아간다. 영속화하지 않는다.
- 데이터가 없는 경우 빈 상태를 제공한다. 로컬 fixture는 즉시 반환되므로 skeleton은 만들지 않는다.

## 품질 기준

- 키보드로 모든 인터랙션에 도달 가능해야 한다.
- 버튼, 입력, 배지의 대비는 WCAG AA를 만족해야 한다.
- 실제 포스터 SVG 자산을 사용하고 이미지 영역의 크기를 미리 확보해 CLS를 방지한다.

## 검증

- 컴포넌트 테스트: 티켓 카드 정보 렌더링, 예약구매 조건 생성, 구매확정 `PAID → CONFIRMED` 전이
- 라우트 테스트: 다섯 경로가 각각 올바른 페이지와 제목을 렌더링, 미지정 경로는 `/`로 리다이렉트
- `npm run build`와 `npm run lint` 통과
- 데스크톱 및 모바일 뷰포트에서 수동 반응형 확인
