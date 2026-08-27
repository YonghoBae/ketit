# GETIT React 프론트엔드 프로토타입 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 백엔드 없이 GETIT의 네 가지 핵심 흐름(마켓 탐색·티켓 상세/구매·예약구매 조건·거래 구매확정)을 클릭해 볼 수 있는 반응형 React 프로토타입을 `frontend/`에 만든다.

**Architecture:** Vite + React + TypeScript SPA. 라우팅은 React Router 5개 경로. 모든 데이터는 `src/data/mockData.ts`의 결정적 fixture에서 오고, 세션 중 변경(조건 추가·주문 생성·구매확정)은 `src/data/store.tsx`의 React Context가 메모리로 보관한다. 페이지는 폭·여백만 소유하고 카드/폼/타임라인은 `src/features/*`가 소유한다. 스타일은 Tailwind CSS v4의 CSS-first `@theme` 블록에 `getit.html`의 `:root` 토큰을 그대로 옮겨 쓴다.

**Tech Stack:** React 19, TypeScript, Vite 7, React Router 7, Tailwind CSS v4 (`@tailwindcss/vite`), Vitest + React Testing Library + jsdom, npm.

**Spec:** `docs/superpowers/specs/2026-08-27-react-frontend-prototype-design.md`

## Global Constraints

- 모든 코드는 `frontend/` 아래에 만든다. 저장소 루트의 `getit.html`과 `assets/`는 수정하지 않는다.
- 포스터 SVG는 `assets/`에서 `frontend/public/assets/`로 **복사**한다. 심볼릭 링크나 Vite alias로 루트를 참조하지 않는다.
- **UI 카피는 "예약구매"**(화면에 보이는 모든 문구), **코드·라우트·타입은 `agent`**(`/agents`, `AgentCard`, `Agent`). "자동구매"는 요구사항 문서를 인용할 때만 쓴다.
- 주문 상태 타입은 정확히 이 7개다: `PAID | TICKET_SENT | CONFIRMED | DISPUTED | REFUND_PENDING | CANCELLED | REFUNDED`. 프로토타입이 실제로 만드는 전이는 주문 생성(`PAID`)과 구매확정(`PAID | TICKET_SENT → CONFIRMED`) 두 개뿐이다.
- 디자인 토큰 정본은 `getit.html`의 `:root` 블록이다. 새 색·반경 값을 발명하지 않는다.
- UI 컴포넌트 라이브러리를 설치하지 않는다. 도메인 UI는 직접 만든다.
- 데이터 접근은 `src/data/store.tsx`의 `useStore()` 훅을 통해서만 한다. 페이지와 feature는 `mockData.ts`의 fixture 배열을 직접 import 하지 않는다.
- 브레이크포인트는 768px 하나다. 미만: 한 열 + 모바일 헤더 + 고정 하단 탭 + 44px 이상 터치 타겟. 이상: 데스크톱 GNB + 최대 폭 1200px 중앙 컨테이너.
- 세션 상태는 영속화하지 않는다. 새로고침하면 fixture 초기값으로 돌아간다.
- skeleton을 만들지 않는다. 로컬 fixture는 즉시 반환된다.

---

## File Structure

| 파일 | 책임 |
| --- | --- |
| `frontend/vite.config.ts` | Vite 플러그인(react, tailwind)과 Vitest 설정 |
| `frontend/src/index.css` | Tailwind import + `@theme` 토큰 |
| `frontend/src/main.tsx` | 진입점, `BrowserRouter` + `StoreProvider` 마운트 |
| `frontend/src/App.tsx` | 라우트 테이블 5개 + `/`로의 fallback 리다이렉트 |
| `frontend/src/data/mockData.ts` | 타입 정의, 결정적 fixture, 순수 조회 함수 |
| `frontend/src/data/store.tsx` | 세션 상태 Context. 조회 + 세 가지 변경(addAgent/createOrder/confirmOrder) |
| `frontend/src/AppShell/AppShell.tsx` | 브레이크포인트별 헤더·하단탭 전환, 페이지 컨테이너 |
| `frontend/src/AppShell/DesktopHeader.tsx` | 1200px GNB |
| `frontend/src/AppShell/MobileHeader.tsx` | 모바일 상단 헤더 |
| `frontend/src/AppShell/MobileBottomNav.tsx` | 모바일 고정 하단 탭 |
| `frontend/src/pages/MarketPage.tsx` | 마켓 홈. 검색바 + 카테고리 + 목록 그리드 |
| `frontend/src/pages/TicketDetailPage.tsx` | 티켓 상세. 2열 Grid + 구매 CTA |
| `frontend/src/pages/AgentListPage.tsx` | 예약구매 조건 목록 |
| `frontend/src/pages/AgentCreatePage.tsx` | 예약구매 조건 생성 폼 |
| `frontend/src/pages/TradePage.tsx` | 거래 진행 + 에스크로 타임라인 + 구매확정 |
| `frontend/src/features/market/TicketCard.tsx` | 티켓 카드 한 장 |
| `frontend/src/features/ticket/PriceBreakdown.tsx` | 정가·판매단가·배송비·수수료 분해 |
| `frontend/src/features/agents/AgentCard.tsx` | 조건 카드 한 장 |
| `frontend/src/features/agents/AgentForm.tsx` | 조건 입력 폼 |
| `frontend/src/features/trade/EscrowTimeline.tsx` | 주문 상태 4단계 타임라인 |

---

### Task 1: 프로젝트 스캐폴딩과 디자인 토큰

**Files:**
- Create: `frontend/` 전체 (Vite 템플릿 산출물)
- Create: `frontend/src/index.css`
- Create: `frontend/vite.config.ts`
- Create: `frontend/src/test/setup.ts`
- Create: `frontend/public/assets/poster-*.svg` (루트 `assets/`에서 복사)
- Test: `frontend/src/index.test.tsx`

**Interfaces:**
- Consumes: 없음 (첫 태스크)
- Produces: `npm run dev|build|lint|test` 명령, Tailwind 토큰 클래스(`bg-page`, `text-ink`, `text-muted`, `bg-green`, `rounded-md`, `shadow-md` 등), `@testing-library/jest-dom` 매처가 등록된 Vitest 환경

- [ ] **Step 1: Vite 템플릿 생성과 의존성 설치**

저장소 루트에서 실행한다.

```bash
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
npm install react-router
npm install -D tailwindcss @tailwindcss/vite vitest jsdom @testing-library/react @testing-library/dom @testing-library/jest-dom @testing-library/user-event
```

- [ ] **Step 2: 포스터 에셋 복사**

```bash
mkdir -p frontend/public/assets
cp assets/poster-*.svg frontend/public/assets/
ls frontend/public/assets/
```

`poster-day6.svg poster-deathnote.svg poster-iu.svg poster-jekyll.svg poster-laughs.svg` 다섯 개가 보여야 한다.

- [ ] **Step 3: `frontend/vite.config.ts` 작성**

```ts
/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
})
```

- [ ] **Step 4: `frontend/src/test/setup.ts` 작성**

```ts
import '@testing-library/jest-dom/vitest'
```

- [ ] **Step 5: `frontend/package.json`에 test 스크립트 추가**

`scripts` 블록이 아래를 포함하게 한다. `dev`, `build`, `lint`, `preview`는 템플릿이 이미 넣어 준다.

```json
"test": "vitest run"
```

- [ ] **Step 6: `frontend/src/index.css`를 토큰 정의로 교체**

파일 전체를 아래로 덮어쓴다. 값은 `getit.html`의 `:root`와 동일하다.

```css
@import "tailwindcss";

@theme {
  --color-ink: #111412;
  --color-ink-secondary: #585e5a;
  --color-muted: #787f7a;
  --color-muted2: #9da39e;
  --color-line: #eaedeb;
  --color-line-subtle: #f0f3f1;
  --color-soft: #f5f7f5;
  --color-surface: #ffffff;
  --color-page: #eceff0;

  --color-green: #0ea668;
  --color-green-deep: #0a7a4c;
  --color-green-soft: #edf8f2;
  --color-green-line: #d1f0df;
  --color-orange: #f26522;
  --color-orange-soft: #fff3ec;

  --shadow-sm: 0 2px 8px rgba(17, 20, 18, 0.04);
  --shadow-md: 0 8px 24px -4px rgba(17, 20, 18, 0.08), 0 2px 6px -1px rgba(17, 20, 18, 0.04);
  --shadow-lg: 0 24px 48px -12px rgba(17, 20, 18, 0.14), 0 4px 16px -2px rgba(17, 20, 18, 0.05);

  --radius-sm: 8px;
  --radius-md: 14px;
  --radius-lg: 20px;
  --radius-pill: 999px;

  --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);

  --font-sans: Pretendard, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
    "Helvetica Neue", sans-serif;
}

body {
  margin: 0;
  background: var(--color-page);
  color: var(--color-ink);
  font-family: var(--font-sans);
  -webkit-font-smoothing: antialiased;
}
```

- [ ] **Step 7: 실패하는 스모크 테스트 작성**

`frontend/src/index.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('renders the GETIT wordmark', () => {
    render(<App />)
    expect(screen.getAllByText('GETIT').length).toBeGreaterThan(0)
  })
})
```

- [ ] **Step 8: 테스트 실행해 실패 확인**

```bash
cd frontend && npm test
```

기대: FAIL. 템플릿의 `App.tsx`에는 `GETIT` 문자열이 없다.

- [ ] **Step 9: `frontend/src/App.tsx`를 최소 구현으로 교체**

```tsx
export default function App() {
  return <h1>GETIT</h1>
}
```

- [ ] **Step 10: `frontend/src/main.tsx` 정리**

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
```

템플릿이 만든 `frontend/src/App.css`는 삭제한다.

```bash
rm frontend/src/App.css
```

- [ ] **Step 11: 테스트·빌드·린트 통과 확인**

```bash
cd frontend && npm test && npm run build && npm run lint
```

기대: 세 명령 모두 PASS.

- [ ] **Step 12: 커밋**

```bash
git add frontend
git commit -m "feat(frontend): scaffold Vite React app with GETIT design tokens"
```

---

### Task 2: 데이터 모델과 fixture

**Files:**
- Create: `frontend/src/data/mockData.ts`
- Test: `frontend/src/data/mockData.test.ts`

**Interfaces:**
- Consumes: Task 1의 Vitest 환경
- Produces:
  - `type OrderStatus = 'PAID' | 'TICKET_SENT' | 'CONFIRMED' | 'DISPUTED' | 'REFUND_PENDING' | 'CANCELLED' | 'REFUNDED'`
  - `type Ticket = { id, title, venue, dateLabel, dday, seatGrade, seatDetail, quantityLabel, price, listPrice, discountPct, delivery, poster, casting, urgent, dutch, category }`
  - `type PayMode = 'AUTO_PAY' | 'NOTIFY_ONLY'`
  - `type Agent = { id, title, poster, conditionSummary, maxPrice, quantityLabel, payMode, status: 'ACTIVE' | 'PAUSED', lastSeen }`
  - `type Order = { id, ticketId, status, method, amount, deliveryFee, listPrice, fee, paidAtLabel }`
  - `type AgentDraft = { title: string; quantityLabel: string; seatGrade: string; maxPrice: number; payMode: PayMode }`
  - `const tickets: Ticket[]`, `const initialAgents: Agent[]`, `const initialOrders: Order[]`
  - `function searchTickets(all: Ticket[], q: string): Ticket[]`
  - `function agentFromDraft(draft: AgentDraft, seq: number): Agent`

- [ ] **Step 1: 실패하는 테스트 작성**

`frontend/src/data/mockData.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  agentFromDraft,
  initialAgents,
  initialOrders,
  searchTickets,
  tickets,
} from './mockData'

describe('fixtures', () => {
  it('provides five tickets with unique ids', () => {
    expect(tickets).toHaveLength(5)
    expect(new Set(tickets.map((t) => t.id)).size).toBe(5)
  })

  it('prices every ticket at or below the official list price', () => {
    for (const t of tickets) {
      expect(t.price).toBeLessThanOrEqual(t.listPrice)
    }
  })

  it('seeds two agents and one PAID order', () => {
    expect(initialAgents).toHaveLength(2)
    expect(initialOrders).toHaveLength(1)
    expect(initialOrders[0].status).toBe('PAID')
  })

  it('points every seeded order at a real ticket', () => {
    for (const o of initialOrders) {
      expect(tickets.some((t) => t.id === o.ticketId)).toBe(true)
    }
  })
})

describe('searchTickets', () => {
  it('returns everything for an empty query', () => {
    expect(searchTickets(tickets, '')).toHaveLength(5)
  })

  it('matches on title regardless of case and surrounding spaces', () => {
    expect(searchTickets(tickets, '  지킬  ').map((t) => t.id)).toEqual(['jekyll'])
    expect(searchTickets(tickets, 'day6')).toHaveLength(1)
    expect(searchTickets(tickets, 'DAY6')).toHaveLength(1)
  })

  it('returns nothing when no title matches', () => {
    expect(searchTickets(tickets, '존재하지않는공연')).toHaveLength(0)
  })
})

describe('agentFromDraft', () => {
  it('builds an ACTIVE agent with a summary of the conditions', () => {
    const agent = agentFromDraft(
      {
        title: '지킬앤하이드',
        quantityLabel: '2매',
        seatGrade: 'VIP석 / R석',
        maxPrice: 150000,
        payMode: 'AUTO_PAY',
      },
      3,
    )

    expect(agent.id).toBe('agent-3')
    expect(agent.status).toBe('ACTIVE')
    expect(agent.maxPrice).toBe(150000)
    expect(agent.conditionSummary).toBe('VIP석 / R석 · 2매 · 150,000원 이하')
  })
})
```

- [ ] **Step 2: 테스트 실행해 실패 확인**

```bash
cd frontend && npm test
```

기대: FAIL — `Failed to resolve import "./mockData"`.

- [ ] **Step 3: `frontend/src/data/mockData.ts` 구현**

카피와 숫자는 `getit.html`의 `home`·`detail`·`agent-home`·`escrow` 화면에서 가져온 값이다.

```ts
export type OrderStatus =
  | 'PAID'
  | 'TICKET_SENT'
  | 'CONFIRMED'
  | 'DISPUTED'
  | 'REFUND_PENDING'
  | 'CANCELLED'
  | 'REFUNDED'

export type PayMode = 'AUTO_PAY' | 'NOTIFY_ONLY'

export type Ticket = {
  id: string
  title: string
  category: '콘서트' | '뮤지컬'
  venue: string
  dateLabel: string
  dday: string
  seatGrade: string
  seatDetail: string
  quantityLabel: string
  price: number
  listPrice: number
  discountPct: number
  delivery: string
  poster: string
  casting: string
  urgent: boolean
  dutch: boolean
}

export type Agent = {
  id: string
  title: string
  poster: string
  conditionSummary: string
  maxPrice: number
  quantityLabel: string
  payMode: PayMode
  status: 'ACTIVE' | 'PAUSED'
  lastSeen: string
}

export type Order = {
  id: string
  ticketId: string
  status: OrderStatus
  method: string
  amount: number
  deliveryFee: number
  listPrice: number
  fee: number
  paidAtLabel: string
}

export type AgentDraft = {
  title: string
  quantityLabel: string
  seatGrade: string
  maxPrice: number
  payMode: PayMode
}

export const won = (value: number) => `${value.toLocaleString('ko-KR')}원`

export const tickets: Ticket[] = [
  {
    id: 'jekyll',
    title: '뮤지컬 지킬앤하이드',
    category: '뮤지컬',
    venue: '샤롯데씨어터',
    dateLabel: '8/25(월) 19:30',
    dday: 'D-1',
    seatGrade: 'R석',
    seatDetail: '2층 3열',
    quantityLabel: '2매 연석',
    price: 148000,
    listPrice: 160000,
    discountPct: 8,
    delivery: '모바일 · 공식양도',
    poster: '/assets/poster-jekyll.svg',
    casting: '지킬/하이드 홍광호 · 루시 선민 · 엠마 윤공주',
    urgent: true,
    dutch: false,
  },
  {
    id: 'laughs',
    title: '뮤지컬 웃는 남자',
    category: '뮤지컬',
    venue: '예술의전당 오페라극장',
    dateLabel: '9/2(화) 19:30',
    dday: 'D-9',
    seatGrade: 'VIP석',
    seatDetail: '1층 2열',
    quantityLabel: '1매',
    price: 178000,
    listPrice: 190000,
    discountPct: 6,
    delivery: '지류 · 실물배송',
    poster: '/assets/poster-laughs.svg',
    casting: '박효신 · 박강현',
    urgent: false,
    dutch: true,
  },
  {
    id: 'day6',
    title: 'DAY6 2026 WORLD TOUR',
    category: '콘서트',
    venue: 'KSPO DOME',
    dateLabel: '9/5(금) 20:00',
    dday: 'D-12',
    seatGrade: '스탠딩',
    seatDetail: 'A구역 312번',
    quantityLabel: '1매',
    price: 121000,
    listPrice: 132000,
    discountPct: 8,
    delivery: '모바일 · 공식양도',
    poster: '/assets/poster-day6.svg',
    casting: 'DAY6',
    urgent: false,
    dutch: false,
  },
  {
    id: 'deathnote',
    title: '뮤지컬 데스노트',
    category: '뮤지컬',
    venue: '충무아트센터 대극장',
    dateLabel: '9/9(화) 19:30',
    dday: 'D-16',
    seatGrade: 'VIP석',
    seatDetail: '1층 5열',
    quantityLabel: '2매 연석',
    price: 166000,
    listPrice: 170000,
    discountPct: 2,
    delivery: '모바일 · 공식양도',
    poster: '/assets/poster-deathnote.svg',
    casting: '옥주현 · 김준수',
    urgent: false,
    dutch: false,
  },
  {
    id: 'iu',
    title: 'IU THE GOLDEN HOUR',
    category: '콘서트',
    venue: '고척스카이돔',
    dateLabel: '9/13(토) 18:00',
    dday: 'D-20',
    seatGrade: 'R석',
    seatDetail: '1층 12열',
    quantityLabel: '2매 연석',
    price: 149000,
    listPrice: 154000,
    discountPct: 3,
    delivery: '지류 · 실물배송',
    poster: '/assets/poster-iu.svg',
    casting: '아이유',
    urgent: false,
    dutch: false,
  },
]

export const initialAgents: Agent[] = [
  {
    id: 'agent-1',
    title: '뮤지컬 지킬앤하이드',
    poster: '/assets/poster-jekyll.svg',
    conditionSummary: 'VIP/R석 · 2매 연석 · 150,000원 이하',
    maxPrice: 150000,
    quantityLabel: '2매 연석',
    payMode: 'AUTO_PAY',
    status: 'ACTIVE',
    lastSeen: '방금 전',
  },
  {
    id: 'agent-2',
    title: 'DAY6 2026 WORLD TOUR',
    poster: '/assets/poster-day6.svg',
    conditionSummary: '스탠딩 · 1매 · 130,000원 이하',
    maxPrice: 130000,
    quantityLabel: '1매',
    payMode: 'NOTIFY_ONLY',
    status: 'PAUSED',
    lastSeen: '2시간 전',
  },
]

export const initialOrders: Order[] = [
  {
    id: 'order-1',
    ticketId: 'jekyll',
    status: 'PAID',
    method: '현대카드 •••• 4921',
    amount: 148000,
    deliveryFee: 0,
    listPrice: 160000,
    fee: 0,
    paidAtLabel: '방금',
  },
]

export function searchTickets(all: Ticket[], q: string): Ticket[] {
  const needle = q.trim().toLowerCase()
  if (!needle) return all
  return all.filter((t) => t.title.toLowerCase().includes(needle))
}

export function agentFromDraft(draft: AgentDraft, seq: number): Agent {
  return {
    id: `agent-${seq}`,
    title: draft.title,
    poster: '/assets/poster-jekyll.svg',
    conditionSummary: `${draft.seatGrade} · ${draft.quantityLabel} · ${won(draft.maxPrice)} 이하`,
    maxPrice: draft.maxPrice,
    quantityLabel: draft.quantityLabel,
    payMode: draft.payMode,
    status: 'ACTIVE',
    lastSeen: '방금 전',
  }
}
```

- [ ] **Step 4: 테스트 통과 확인**

```bash
cd frontend && npm test
```

기대: PASS.

- [ ] **Step 5: 커밋**

```bash
git add frontend/src/data
git commit -m "feat(frontend): add ticket, agent and order fixtures with search helper"
```

---

### Task 3: 세션 상태 스토어

**Files:**
- Create: `frontend/src/data/store.tsx`
- Test: `frontend/src/data/store.test.tsx`

**Interfaces:**
- Consumes: Task 2의 `tickets`, `initialAgents`, `initialOrders`, `agentFromDraft`, 타입 전체
- Produces:
  - `function StoreProvider({ children }: { children: ReactNode }): JSX.Element`
  - `function useStore(): Store`, 여기서
    ```ts
    type Store = {
      tickets: Ticket[]
      agents: Agent[]
      orders: Order[]
      getTicket(id: string): Ticket | undefined
      getOrder(id: string): Order | undefined
      addAgent(draft: AgentDraft): Agent
      createOrder(ticketId: string): Order
      confirmOrder(orderId: string): void
    }
    ```
  - `createOrder`는 `status: 'PAID'`인 새 주문을 만들고 그 주문을 반환한다.
  - `confirmOrder`는 `PAID` 또는 `TICKET_SENT` 주문만 `CONFIRMED`로 바꾸고, 그 밖의 상태는 그대로 둔다 (ESCROW-STATE-002·008).

- [ ] **Step 1: 실패하는 테스트 작성**

`frontend/src/data/store.test.tsx`:

```tsx
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { StoreProvider, useStore } from './store'

const wrapper = ({ children }: { children: ReactNode }) => (
  <StoreProvider>{children}</StoreProvider>
)

describe('useStore', () => {
  it('starts from the fixtures', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    expect(result.current.tickets).toHaveLength(5)
    expect(result.current.agents).toHaveLength(2)
    expect(result.current.orders).toHaveLength(1)
  })

  it('adds an agent from a draft', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    act(() => {
      result.current.addAgent({
        title: '뮤지컬 데스노트',
        quantityLabel: '2매',
        seatGrade: 'VIP석 / R석',
        maxPrice: 165000,
        payMode: 'AUTO_PAY',
      })
    })
    expect(result.current.agents).toHaveLength(3)
    expect(result.current.agents[0].title).toBe('뮤지컬 데스노트')
    expect(result.current.agents[0].status).toBe('ACTIVE')
  })

  it('creates a PAID order priced from the ticket', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    let id = ''
    act(() => {
      id = result.current.createOrder('day6').id
    })
    const order = result.current.getOrder(id)!
    expect(order.status).toBe('PAID')
    expect(order.amount).toBe(121000)
    expect(order.listPrice).toBe(132000)
    expect(order.fee).toBe(0)
  })

  it('confirms a PAID order', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    act(() => {
      result.current.confirmOrder('order-1')
    })
    expect(result.current.getOrder('order-1')!.status).toBe('CONFIRMED')
  })

  it('leaves an already CONFIRMED order untouched', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    act(() => {
      result.current.confirmOrder('order-1')
    })
    act(() => {
      result.current.confirmOrder('order-1')
    })
    expect(result.current.getOrder('order-1')!.status).toBe('CONFIRMED')
    expect(result.current.orders).toHaveLength(1)
  })
})
```

- [ ] **Step 2: 테스트 실행해 실패 확인**

```bash
cd frontend && npm test src/data/store.test.tsx
```

기대: FAIL — `Failed to resolve import "./store"`.

- [ ] **Step 3: `frontend/src/data/store.tsx` 구현**

```tsx
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import {
  agentFromDraft,
  initialAgents,
  initialOrders,
  tickets as ticketFixtures,
  type Agent,
  type AgentDraft,
  type Order,
  type Ticket,
} from './mockData'

type Store = {
  tickets: Ticket[]
  agents: Agent[]
  orders: Order[]
  getTicket(id: string): Ticket | undefined
  getOrder(id: string): Order | undefined
  addAgent(draft: AgentDraft): Agent
  createOrder(ticketId: string): Order
  confirmOrder(orderId: string): void
}

const StoreContext = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [agents, setAgents] = useState<Agent[]>(initialAgents)
  const [orders, setOrders] = useState<Order[]>(initialOrders)

  const value = useMemo<Store>(() => {
    const getTicket = (id: string) => ticketFixtures.find((t) => t.id === id)

    return {
      tickets: ticketFixtures,
      agents,
      orders,
      getTicket,
      getOrder: (id) => orders.find((o) => o.id === id),
      addAgent(draft) {
        const agent = agentFromDraft(draft, agents.length + 1)
        setAgents((prev) => [agent, ...prev])
        return agent
      },
      createOrder(ticketId) {
        const ticket = getTicket(ticketId)
        if (!ticket) throw new Error(`unknown ticket: ${ticketId}`)
        const order: Order = {
          id: `order-${orders.length + 1}`,
          ticketId,
          status: 'PAID',
          method: '현대카드 •••• 4921',
          amount: ticket.price,
          deliveryFee: 0,
          listPrice: ticket.listPrice,
          fee: 0,
          paidAtLabel: '방금',
        }
        setOrders((prev) => [...prev, order])
        return order
      },
      confirmOrder(orderId) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId && (o.status === 'PAID' || o.status === 'TICKET_SENT')
              ? { ...o, status: 'CONFIRMED' }
              : o,
          ),
        )
      },
    }
  }, [agents, orders])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): Store {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore must be used inside StoreProvider')
  return store
}
```

- [ ] **Step 4: 테스트 통과 확인**

```bash
cd frontend && npm test
```

기대: PASS. Task 2의 테스트도 계속 통과해야 한다.

- [ ] **Step 5: 커밋**

```bash
git add frontend/src/data
git commit -m "feat(frontend): add session store with agent creation and order confirmation"
```

---

### Task 4: 앱 셸과 라우팅

**Files:**
- Create: `frontend/src/AppShell/AppShell.tsx`
- Create: `frontend/src/AppShell/DesktopHeader.tsx`
- Create: `frontend/src/AppShell/MobileHeader.tsx`
- Create: `frontend/src/AppShell/MobileBottomNav.tsx`
- Modify: `frontend/src/App.tsx` (전체 교체)
- Modify: `frontend/src/main.tsx` (Provider 두 개 추가)
- Delete: `frontend/src/index.test.tsx` (Task 1의 스모크 테스트를 라우트 테스트가 대체한다)
- Test: `frontend/src/App.test.tsx`

**Interfaces:**
- Consumes: Task 3의 `StoreProvider`
- Produces:
  - `App`이 `/`, `/tickets/:ticketId`, `/agents`, `/agents/new`, `/trade/:orderId` 다섯 라우트와 그 밖의 경로 → `/` 리다이렉트를 제공한다.
  - 각 페이지는 `<h1>`을 하나 렌더링한다: `마켓`, `티켓 상세`, `예약구매`, `예약구매 조건 설정`, `거래 진행`.
  - `AppShell`이 `<Outlet />`을 감싸며 최대 폭 1200px 컨테이너를 소유한다.

- [ ] **Step 1: 실패하는 라우트 테스트 작성**

`frontend/src/App.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from './App'
import { StoreProvider } from './data/store'

function renderAt(path: string) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StoreProvider>,
  )
}

describe('routes', () => {
  it.each([
    ['/', '마켓'],
    ['/tickets/jekyll', '티켓 상세'],
    ['/agents', '예약구매'],
    ['/agents/new', '예약구매 조건 설정'],
    ['/trade/order-1', '거래 진행'],
  ])('renders %s with heading %s', (path, heading) => {
    renderAt(path)
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
  })

  it('redirects an unknown path to the market home', () => {
    renderAt('/nope/nope')
    expect(screen.getByRole('heading', { level: 1, name: '마켓' })).toBeInTheDocument()
  })

  it('renders the global navigation', () => {
    renderAt('/')
    expect(screen.getAllByRole('link', { name: '예약구매' }).length).toBeGreaterThan(0)
  })
})
```

- [ ] **Step 2: 테스트 실행해 실패 확인**

```bash
cd frontend && rm src/index.test.tsx && npm test src/App.test.tsx
```

기대: FAIL — 현재 `App`은 `<h1>GETIT</h1>`만 렌더링한다.

- [ ] **Step 3: 헤더·하단탭 구현**

`frontend/src/AppShell/DesktopHeader.tsx`:

```tsx
import { NavLink } from 'react-router'

const links = [
  { to: '/', label: '마켓' },
  { to: '/agents', label: '예약구매' },
]

export default function DesktopHeader() {
  return (
    <header className="hidden border-b border-line bg-surface md:block">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-8 px-6">
        <NavLink to="/" className="text-xl font-bold tracking-tight text-ink">
          GETIT
        </NavLink>
        <nav className="flex items-center gap-6">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === '/'}
              className={({ isActive }) =>
                `text-sm font-semibold ${isActive ? 'text-green' : 'text-muted'}`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <p className="ml-auto text-xs text-muted">모든 매물이 정가 이하 · 수수료 포함</p>
      </div>
    </header>
  )
}
```

`frontend/src/AppShell/MobileHeader.tsx`:

```tsx
import { NavLink } from 'react-router'

export default function MobileHeader() {
  return (
    <header className="flex h-14 items-center border-b border-line bg-surface px-4 md:hidden">
      <NavLink to="/" className="text-lg font-bold tracking-tight text-ink">
        GETIT
      </NavLink>
    </header>
  )
}
```

`frontend/src/AppShell/MobileBottomNav.tsx`:

```tsx
import { NavLink } from 'react-router'

const links = [
  { to: '/', label: '마켓' },
  { to: '/agents', label: '예약구매' },
]

export default function MobileBottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-surface md:hidden">
      {links.map((link) => (
        <NavLink
          key={link.to}
          to={link.to}
          end={link.to === '/'}
          className={({ isActive }) =>
            `flex min-h-[56px] flex-1 items-center justify-center text-sm font-semibold ${
              isActive ? 'text-green' : 'text-muted'
            }`
          }
        >
          {link.label}
        </NavLink>
      ))}
    </nav>
  )
}
```

- [ ] **Step 4: `frontend/src/AppShell/AppShell.tsx` 구현**

```tsx
import { Outlet } from 'react-router'
import DesktopHeader from './DesktopHeader'
import MobileBottomNav from './MobileBottomNav'
import MobileHeader from './MobileHeader'

export default function AppShell() {
  return (
    <div className="min-h-screen bg-page">
      <DesktopHeader />
      <MobileHeader />
      <main className="mx-auto max-w-[1200px] px-4 pb-24 pt-4 md:px-6 md:pb-12 md:pt-8">
        <Outlet />
      </main>
      <MobileBottomNav />
    </div>
  )
}
```

- [ ] **Step 5: 페이지 다섯 개를 제목만 있는 최소 구현으로 만들기**

`frontend/src/pages/MarketPage.tsx`:

```tsx
export default function MarketPage() {
  return <h1 className="text-2xl font-bold text-ink">마켓</h1>
}
```

같은 형태로 나머지 네 개를 만든다. 각각 제목 문자열만 다르다.

- `frontend/src/pages/TicketDetailPage.tsx` → `티켓 상세`
- `frontend/src/pages/AgentListPage.tsx` → `예약구매`
- `frontend/src/pages/AgentCreatePage.tsx` → `예약구매 조건 설정`
- `frontend/src/pages/TradePage.tsx` → `거래 진행`

- [ ] **Step 6: `frontend/src/App.tsx` 교체**

```tsx
import { Navigate, Route, Routes } from 'react-router'
import AppShell from './AppShell/AppShell'
import AgentCreatePage from './pages/AgentCreatePage'
import AgentListPage from './pages/AgentListPage'
import MarketPage from './pages/MarketPage'
import TicketDetailPage from './pages/TicketDetailPage'
import TradePage from './pages/TradePage'

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<MarketPage />} />
        <Route path="/tickets/:ticketId" element={<TicketDetailPage />} />
        <Route path="/agents" element={<AgentListPage />} />
        <Route path="/agents/new" element={<AgentCreatePage />} />
        <Route path="/trade/:orderId" element={<TradePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
```

- [ ] **Step 7: `frontend/src/main.tsx` 교체**

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App.tsx'
import { StoreProvider } from './data/store'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StoreProvider>
  </StrictMode>,
)
```

- [ ] **Step 8: 테스트·빌드 통과 확인**

```bash
cd frontend && npm test && npm run build
```

기대: PASS.

- [ ] **Step 9: 커밋**

```bash
git add frontend
git commit -m "feat(frontend): add responsive app shell and five routes"
```

---

### Task 5: 마켓 홈과 티켓 카드

**Files:**
- Create: `frontend/src/features/market/TicketCard.tsx`
- Modify: `frontend/src/pages/MarketPage.tsx` (전체 교체)
- Test: `frontend/src/pages/MarketPage.test.tsx`

**Interfaces:**
- Consumes: Task 3의 `useStore()`, Task 2의 `Ticket`·`won`·`searchTickets`
- Produces: `TicketCard({ ticket }: { ticket: Ticket })` — 카드 전체가 `/tickets/:id`로 가는 링크다. 마켓 홈은 `?q=` 검색 파라미터를 읽고 쓴다.

- [ ] **Step 1: 실패하는 테스트 작성**

`frontend/src/pages/MarketPage.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { StoreProvider } from '../data/store'

function renderAt(path: string) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StoreProvider>,
  )
}

describe('MarketPage', () => {
  it('lists every ticket with price, list price and discount', () => {
    renderAt('/')
    expect(screen.getAllByRole('link', { name: /뮤지컬|DAY6|IU/ })).toHaveLength(5)
    expect(screen.getByText('148,000원')).toBeInTheDocument()
    expect(screen.getByText('정가 160,000원')).toBeInTheDocument()
    expect(screen.getByText('-8%', { exact: false })).toBeInTheDocument()
  })

  it('marks the urgent listing', () => {
    renderAt('/')
    expect(screen.getByText('마감임박')).toBeInTheDocument()
  })

  it('marks the dutch auction listing', () => {
    renderAt('/')
    expect(screen.getByText('실시간 인하 중')).toBeInTheDocument()
  })

  it('filters by the q search param', () => {
    renderAt('/?q=데스노트')
    expect(screen.getByText('뮤지컬 데스노트')).toBeInTheDocument()
    expect(screen.queryByText('DAY6 2026 WORLD TOUR')).not.toBeInTheDocument()
  })

  it('filters as the user types in the search box', async () => {
    const user = userEvent.setup()
    renderAt('/')
    await user.type(screen.getByRole('searchbox', { name: '공연 검색' }), 'IU')
    expect(screen.getByText('IU THE GOLDEN HOUR')).toBeInTheDocument()
    expect(screen.queryByText('뮤지컬 지킬앤하이드')).not.toBeInTheDocument()
  })

  it('shows an empty state when nothing matches', () => {
    renderAt('/?q=없는공연')
    expect(screen.getByText('조건에 맞는 매물이 없어요.')).toBeInTheDocument()
  })

  it('links a card to its detail route', () => {
    renderAt('/')
    expect(screen.getByRole('link', { name: /뮤지컬 지킬앤하이드/ })).toHaveAttribute(
      'href',
      '/tickets/jekyll',
    )
  })
})
```

- [ ] **Step 2: 테스트 실행해 실패 확인**

```bash
cd frontend && npm test src/pages/MarketPage.test.tsx
```

기대: FAIL — 현재 `MarketPage`는 제목만 렌더링한다.

- [ ] **Step 3: `frontend/src/features/market/TicketCard.tsx` 구현**

```tsx
import { Link } from 'react-router'
import { won, type Ticket } from '../../data/mockData'

export default function TicketCard({ ticket }: { ticket: Ticket }) {
  return (
    <Link
      to={`/tickets/${ticket.id}`}
      className="flex flex-col gap-3 rounded-md bg-surface p-4 shadow-sm transition-shadow hover:shadow-md"
    >
      <img
        src={ticket.poster}
        alt=""
        width={320}
        height={440}
        className="aspect-[8/11] w-full rounded-sm object-cover"
      />
      <div className="flex flex-wrap items-center gap-1.5">
        {ticket.urgent && (
          <span className="rounded-pill bg-orange-soft px-2 py-0.5 text-xs font-semibold text-orange">
            마감임박
          </span>
        )}
        {ticket.dutch && (
          <span className="rounded-pill bg-orange-soft px-2 py-0.5 text-xs font-semibold text-orange">
            실시간 인하 중
          </span>
        )}
        <span className="rounded-pill bg-green-soft px-2 py-0.5 text-xs font-semibold text-green-deep">
          안전결제
        </span>
      </div>
      <div>
        <h3 className="text-base font-bold text-ink">{ticket.title}</h3>
        <p className="mt-0.5 text-sm text-muted">
          {ticket.dateLabel} · {ticket.dday}
        </p>
        <p className="mt-0.5 text-sm text-ink-secondary">
          {ticket.seatGrade} {ticket.seatDetail} · {ticket.quantityLabel}
        </p>
      </div>
      <div className="mt-auto">
        <p className="text-lg font-bold text-ink">{won(ticket.price)}</p>
        <p className="text-xs text-muted2">
          정가 {won(ticket.listPrice)} <span className="text-green">-{ticket.discountPct}%</span>
        </p>
        <p className="mt-1 text-xs text-muted">{ticket.delivery}</p>
      </div>
    </Link>
  )
}
```

- [ ] **Step 4: `frontend/src/pages/MarketPage.tsx` 교체**

```tsx
import { useSearchParams } from 'react-router'
import { searchTickets } from '../data/mockData'
import { useStore } from '../data/store'
import TicketCard from '../features/market/TicketCard'

export default function MarketPage() {
  const { tickets } = useStore()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const results = searchTickets(tickets, q)

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold text-ink">마켓</h1>
      <label className="flex flex-col gap-1.5">
        <span className="sr-only">공연 검색</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {})}
          placeholder="공연명을 검색하세요"
          aria-label="공연 검색"
          className="min-h-[44px] rounded-md border border-line bg-surface px-4 text-base text-ink placeholder:text-muted2 focus:border-green focus:outline-none"
        />
      </label>
      <p className="text-sm text-muted">모든 매물이 정가 이하 · 수수료 포함</p>
      {results.length === 0 ? (
        <p className="rounded-md bg-surface p-8 text-center text-sm text-muted">
          조건에 맞는 매물이 없어요.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {results.map((ticket) => (
            <TicketCard key={ticket.id} ticket={ticket} />
          ))}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 5: 테스트 통과 확인**

```bash
cd frontend && npm test
```

기대: PASS.

- [ ] **Step 6: 커밋**

```bash
git add frontend/src
git commit -m "feat(frontend): add market home with ticket cards and query search"
```

---

### Task 6: 티켓 상세와 구매 시작

**Files:**
- Create: `frontend/src/features/ticket/PriceBreakdown.tsx`
- Modify: `frontend/src/pages/TicketDetailPage.tsx` (전체 교체)
- Test: `frontend/src/pages/TicketDetailPage.test.tsx`

**Interfaces:**
- Consumes: Task 3의 `useStore()` (`getTicket`, `createOrder`), Task 2의 `won`
- Produces: `PriceBreakdown({ listPrice, price, discountPct, deliveryLabel }: { listPrice: number; price: number; discountPct: number; deliveryLabel: string })`. 상세 페이지의 구매 CTA는 `createOrder(ticketId)` 후 `navigate(/trade/${order.id})`로 이동한다.

- [ ] **Step 1: 실패하는 테스트 작성**

`frontend/src/pages/TicketDetailPage.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { StoreProvider } from '../data/store'

function renderAt(path: string) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StoreProvider>,
  )
}

describe('TicketDetailPage', () => {
  it('shows performance, seat and casting information', () => {
    renderAt('/tickets/jekyll')
    expect(screen.getByText('뮤지컬 지킬앤하이드')).toBeInTheDocument()
    expect(screen.getByText('샤롯데씨어터')).toBeInTheDocument()
    expect(screen.getByText('R석 2층 3열 · 2매 연석')).toBeInTheDocument()
    expect(
      screen.getByText('지킬/하이드 홍광호 · 루시 선민 · 엠마 윤공주'),
    ).toBeInTheDocument()
  })

  it('breaks down the price with a zero platform fee', () => {
    renderAt('/tickets/jekyll')
    expect(screen.getByText('정가 (KOPIS 연동)')).toBeInTheDocument()
    expect(screen.getByText('160,000원')).toBeInTheDocument()
    expect(screen.getByText('148,000원')).toBeInTheDocument()
    expect(screen.getByText('0원 (수수료 무료)')).toBeInTheDocument()
  })

  it('redirects an unknown ticket id to the market home', () => {
    renderAt('/tickets/nope')
    expect(screen.getByRole('heading', { level: 1, name: '마켓' })).toBeInTheDocument()
  })

  it('creates a PAID order and moves to the trade route', async () => {
    const user = userEvent.setup()
    renderAt('/tickets/day6')
    await user.click(screen.getByRole('button', { name: '안전결제로 구매하기' }))
    expect(screen.getByRole('heading', { level: 1, name: '거래 진행' })).toBeInTheDocument()
    expect(screen.getByText('안전결제가 완료됐어요')).toBeInTheDocument()
    expect(screen.getByText('DAY6 2026 WORLD TOUR')).toBeInTheDocument()
  })
})
```

> 마지막 케이스는 Task 7의 `TradePage`가 완성돼야 통과한다. Task 6에서는 라우트 이동과 `거래 진행` 제목까지만 확인하고, `안전결제가 완료됐어요`·공연명 단언은 Task 7 완료 후 통과한다. Task 6의 Step 5에서 이 케이스가 부분 실패해도 나머지 세 케이스가 통과하면 진행한다.

- [ ] **Step 2: 테스트 실행해 실패 확인**

```bash
cd frontend && npm test src/pages/TicketDetailPage.test.tsx
```

기대: FAIL — 현재 `TicketDetailPage`는 제목만 렌더링한다.

- [ ] **Step 3: `frontend/src/features/ticket/PriceBreakdown.tsx` 구현**

```tsx
import { won } from '../../data/mockData'

type Props = {
  listPrice: number
  price: number
  discountPct: number
  deliveryLabel: string
}

export default function PriceBreakdown({
  listPrice,
  price,
  discountPct,
  deliveryLabel,
}: Props) {
  const rows = [
    { label: '정가 (KOPIS 연동)', value: won(listPrice) },
    { label: '판매단가', value: `${won(price)} (${discountPct}% 할인)` },
    { label: '배송비', value: `0원 (${deliveryLabel})` },
    { label: '플랫폼 중개 수수료', value: '0원 (수수료 무료)' },
  ]

  return (
    <dl className="flex flex-col gap-2 rounded-md bg-soft p-4">
      {rows.map((row) => (
        <div key={row.label} className="flex items-baseline justify-between gap-4">
          <dt className="text-sm text-muted">{row.label}</dt>
          <dd className="text-sm font-semibold text-ink">{row.value}</dd>
        </div>
      ))}
      <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-line pt-3">
        <dt className="text-sm font-semibold text-ink">결제 금액</dt>
        <dd className="text-xl font-bold text-ink">{won(price)}</dd>
      </div>
    </dl>
  )
}
```

- [ ] **Step 4: `frontend/src/pages/TicketDetailPage.tsx` 교체**

```tsx
import { Navigate, useNavigate, useParams } from 'react-router'
import { useStore } from '../data/store'
import PriceBreakdown from '../features/ticket/PriceBreakdown'

export default function TicketDetailPage() {
  const { ticketId } = useParams()
  const { getTicket, createOrder } = useStore()
  const navigate = useNavigate()
  const ticket = getTicket(ticketId ?? '')

  if (!ticket) return <Navigate to="/" replace />

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold text-ink">티켓 상세</h1>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[320px_1fr]">
        <img
          src={ticket.poster}
          alt=""
          width={320}
          height={440}
          className="aspect-[8/11] w-full rounded-md object-cover shadow-md"
        />
        <div className="flex flex-col gap-4">
          <div>
            <h2 className="text-xl font-bold text-ink">{ticket.title}</h2>
            <p className="mt-1 text-sm text-muted">
              {ticket.dateLabel} · {ticket.dday}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-3 rounded-md bg-surface p-4">
            <div>
              <dt className="text-xs text-muted">공연장</dt>
              <dd className="text-sm font-semibold text-ink">{ticket.venue}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">좌석</dt>
              <dd className="text-sm font-semibold text-ink">
                {ticket.seatGrade} {ticket.seatDetail} · {ticket.quantityLabel}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-muted">캐스팅</dt>
              <dd className="text-sm font-semibold text-ink">{ticket.casting}</dd>
            </div>
          </dl>
          <PriceBreakdown
            listPrice={ticket.listPrice}
            price={ticket.price}
            discountPct={ticket.discountPct}
            deliveryLabel={ticket.delivery}
          />
          <button
            type="button"
            onClick={() => navigate(`/trade/${createOrder(ticket.id).id}`)}
            className="min-h-[52px] rounded-md bg-green text-base font-bold text-surface transition-colors hover:bg-green-deep"
          >
            안전결제로 구매하기
          </button>
          <p className="text-xs text-muted">
            결제 대금은 GETIT 에스크로가 보관하며, 구매확정 시 판매자에게 정산돼요.
          </p>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 5: 테스트 실행**

```bash
cd frontend && npm test src/pages/TicketDetailPage.test.tsx
```

기대: 앞의 세 케이스 PASS. 마지막 `creates a PAID order...` 케이스는 `거래 진행` 제목까지는 통과하고 `안전결제가 완료됐어요`에서 FAIL한다 — Task 7이 이를 마저 통과시킨다.

- [ ] **Step 6: 커밋**

```bash
git add frontend/src
git commit -m "feat(frontend): add ticket detail with price breakdown and purchase CTA"
```

---

### Task 7: 거래·에스크로와 구매확정

**Files:**
- Create: `frontend/src/features/trade/EscrowTimeline.tsx`
- Modify: `frontend/src/pages/TradePage.tsx` (전체 교체)
- Test: `frontend/src/pages/TradePage.test.tsx`

**Interfaces:**
- Consumes: Task 3의 `useStore()` (`getOrder`, `getTicket`, `confirmOrder`), Task 2의 `won`·`OrderStatus`
- Produces: `EscrowTimeline({ status }: { status: OrderStatus })` — 4단계를 렌더링하고 각 단계의 상태 배지를 `status`에서 계산한다. `PAID`이면 1단계만 `완료`, `CONFIRMED`이면 네 단계 모두 `완료`.

- [ ] **Step 1: 실패하는 테스트 작성**

`frontend/src/pages/TradePage.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { StoreProvider } from '../data/store'

function renderAt(path: string) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StoreProvider>,
  )
}

describe('TradePage', () => {
  it('shows the paid order with its ticket and escrow timeline', () => {
    renderAt('/trade/order-1')
    expect(screen.getByText('안전결제가 완료됐어요')).toBeInTheDocument()
    expect(screen.getByText('뮤지컬 지킬앤하이드')).toBeInTheDocument()
    expect(screen.getByText('현대카드 •••• 4921')).toBeInTheDocument()
    expect(screen.getByText('1. 결제 완료 (PAID)')).toBeInTheDocument()
    expect(screen.getByText('4. 구매확정 → 판매자 정산 (CONFIRMED)')).toBeInTheDocument()
  })

  it('redirects an unknown order id to the market home', () => {
    renderAt('/trade/nope')
    expect(screen.getByRole('heading', { level: 1, name: '마켓' })).toBeInTheDocument()
  })

  it('confirms the purchase and closes the order', async () => {
    const user = userEvent.setup()
    renderAt('/trade/order-1')
    await user.click(screen.getByRole('button', { name: '구매확정하기' }))
    expect(screen.getByText('구매확정이 완료됐어요')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '구매확정하기' })).not.toBeInTheDocument()
    expect(screen.getByText('정산 완료')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: 테스트 실행해 실패 확인**

```bash
cd frontend && npm test src/pages/TradePage.test.tsx
```

기대: FAIL — 현재 `TradePage`는 제목만 렌더링한다.

- [ ] **Step 3: `frontend/src/features/trade/EscrowTimeline.tsx` 구현**

```tsx
import type { OrderStatus } from '../../data/mockData'

const steps = [
  {
    title: '1. 결제 완료 (PAID)',
    body: '등록된 카드로 안전결제가 승인되었어요.',
  },
  {
    title: '2. 티켓 전달 (TICKET_SENT)',
    body: '판매자가 모바일 티켓 링크를 구매자에게 전송해요.',
  },
  {
    title: '3. GETIT 대금 보관 (에스크로)',
    body: '현장 확인을 위해 공연 시점까지 대금을 보호해요.',
  },
  {
    title: '4. 구매확정 → 판매자 정산 (CONFIRMED)',
    body: '구매확정 시 판매자 정산계좌로 대금이 100% 입금돼요.',
  },
]

export default function EscrowTimeline({ status }: { status: OrderStatus }) {
  const done = status === 'CONFIRMED' ? 4 : 1

  return (
    <ol className="flex flex-col gap-3 rounded-md bg-surface p-4">
      {steps.map((step, i) => {
        const complete = i < done
        return (
          <li key={step.title} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-pill ${
                complete ? 'bg-green' : 'bg-line'
              }`}
            />
            <div className="flex-1">
              <p className="text-sm font-semibold text-ink">{step.title}</p>
              <p className="mt-0.5 text-xs text-muted">{step.body}</p>
            </div>
            <span
              className={`rounded-pill px-2 py-0.5 text-xs font-semibold ${
                complete ? 'bg-green-soft text-green-deep' : 'bg-soft text-muted'
              }`}
            >
              {complete ? '완료' : '대기'}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
```

- [ ] **Step 4: `frontend/src/pages/TradePage.tsx` 교체**

```tsx
import { Navigate, useParams } from 'react-router'
import { won } from '../data/mockData'
import { useStore } from '../data/store'
import EscrowTimeline from '../features/trade/EscrowTimeline'

export default function TradePage() {
  const { orderId } = useParams()
  const { getOrder, getTicket, confirmOrder } = useStore()
  const order = getOrder(orderId ?? '')
  const ticket = order && getTicket(order.ticketId)

  if (!order || !ticket) return <Navigate to="/" replace />

  const confirmed = order.status === 'CONFIRMED'

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold text-ink">거래 진행</h1>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-4">
          <div className="rounded-md bg-surface p-5">
            <p className="text-lg font-bold text-ink">
              {confirmed ? '구매확정이 완료됐어요' : '안전결제가 완료됐어요'}
            </p>
            <p className="mt-1 text-sm text-muted">
              {confirmed
                ? '판매자 정산계좌로 대금이 입금됐어요. 이 주문은 종결됐어요.'
                : '판매자 양도부터 양도 확인까지 거래 상태를 계속 확인해요.'}
            </p>
            <p className="mt-3 text-sm text-ink-secondary">
              {order.method} · {won(order.amount)} · {order.paidAtLabel}
            </p>
          </div>
          <EscrowTimeline status={order.status} />
        </div>
        <aside className="flex h-fit flex-col gap-4 rounded-md bg-surface p-5">
          <div>
            <p className="text-xs text-muted">티켓</p>
            <p className="text-base font-bold text-ink">{ticket.title}</p>
            <p className="mt-0.5 text-sm text-muted">
              {ticket.dateLabel} · {ticket.seatGrade} {ticket.seatDetail} ·{' '}
              {ticket.quantityLabel}
            </p>
          </div>
          <dl className="flex flex-col gap-2 border-t border-line pt-4">
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-muted">티켓 금액</dt>
              <dd className="text-sm font-semibold text-ink">{won(order.amount)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-muted">배송비</dt>
              <dd className="text-sm font-semibold text-ink">{won(order.deliveryFee)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-muted">플랫폼 중개 수수료</dt>
              <dd className="text-sm font-semibold text-ink">0원 (수수료 무료)</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-line pt-2">
              <dt className="text-sm font-semibold text-ink">판매자 정산 예정액</dt>
              <dd className="text-sm font-bold text-ink">{won(order.amount)}</dd>
            </div>
          </dl>
          {confirmed ? (
            <p className="rounded-md bg-green-soft px-4 py-3 text-center text-sm font-semibold text-green-deep">
              정산 완료
            </p>
          ) : (
            <button
              type="button"
              onClick={() => confirmOrder(order.id)}
              className="min-h-[52px] rounded-md bg-green text-base font-bold text-surface transition-colors hover:bg-green-deep"
            >
              구매확정하기
            </button>
          )}
          <p className="text-xs text-muted">
            구매확정하면 되돌릴 수 없어요. 확정하지 않으면 공연 시작 24시간 후 자동으로
            확정돼요.
          </p>
        </aside>
      </div>
    </div>
  )
}
```

- [ ] **Step 5: 전체 테스트 통과 확인**

```bash
cd frontend && npm test
```

기대: PASS. Task 6에서 부분 실패했던 `creates a PAID order and moves to the trade route`도 이제 통과한다.

- [ ] **Step 6: 커밋**

```bash
git add frontend/src
git commit -m "feat(frontend): add trade page with escrow timeline and purchase confirmation"
```

---

### Task 8: 예약구매 목록과 조건 생성

**Files:**
- Create: `frontend/src/features/agents/AgentCard.tsx`
- Create: `frontend/src/features/agents/AgentForm.tsx`
- Modify: `frontend/src/pages/AgentListPage.tsx` (전체 교체)
- Modify: `frontend/src/pages/AgentCreatePage.tsx` (전체 교체)
- Test: `frontend/src/pages/AgentPages.test.tsx`

**Interfaces:**
- Consumes: Task 3의 `useStore()` (`agents`, `addAgent`), Task 2의 `Agent`·`AgentDraft`·`PayMode`·`won`
- Produces:
  - `AgentCard({ agent }: { agent: Agent })`
  - `AgentForm({ onSubmit }: { onSubmit: (draft: AgentDraft) => void })` — 제출 시 `onSubmit(draft)`를 호출한다. 공연명이 비었거나 상한가가 0 이하이면 제출하지 않고 오류 메시지를 보인다.
  - 생성 페이지는 제출 후 `/agents`로 이동한다.

- [ ] **Step 1: 실패하는 테스트 작성**

`frontend/src/pages/AgentPages.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { StoreProvider } from '../data/store'

function renderAt(path: string) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StoreProvider>,
  )
}

describe('AgentListPage', () => {
  it('lists the seeded conditions with their state and pay mode', () => {
    renderAt('/agents')
    expect(screen.getByText('진행 중인 예약구매 (2건)')).toBeInTheDocument()
    expect(screen.getByText('VIP/R석 · 2매 연석 · 150,000원 이하')).toBeInTheDocument()
    expect(screen.getByText('자동 결제 (AUTO_PAY)')).toBeInTheDocument()
    expect(screen.getByText('알림 전용 (NOTIFY_ONLY)')).toBeInTheDocument()
    expect(screen.getByText('매칭 대기')).toBeInTheDocument()
    expect(screen.getByText('일시정지')).toBeInTheDocument()
  })

  it('links to the creation form', () => {
    renderAt('/agents')
    expect(screen.getByRole('link', { name: '조건 직접 입력' })).toHaveAttribute(
      'href',
      '/agents/new',
    )
  })
})

describe('AgentCreatePage', () => {
  it('rejects an empty performance title', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    await user.click(screen.getByRole('button', { name: '조건 등록하기' }))
    expect(screen.getByText('공연명을 입력해주세요.')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 1, name: '예약구매 조건 설정' }),
    ).toBeInTheDocument()
  })

  it('rejects a non-positive price cap', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    await user.type(screen.getByLabelText('공연명 (KOPIS 연동)'), '뮤지컬 데스노트')
    await user.clear(screen.getByLabelText('최대 희망 단가 (1매당 상한선)'))
    await user.type(screen.getByLabelText('최대 희망 단가 (1매당 상한선)'), '0')
    await user.click(screen.getByRole('button', { name: '조건 등록하기' }))
    expect(screen.getByText('상한가를 1원 이상으로 입력해주세요.')).toBeInTheDocument()
  })

  it('adds the condition and returns to the list', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    await user.type(screen.getByLabelText('공연명 (KOPIS 연동)'), '뮤지컬 데스노트')
    await user.clear(screen.getByLabelText('최대 희망 단가 (1매당 상한선)'))
    await user.type(screen.getByLabelText('최대 희망 단가 (1매당 상한선)'), '165000')
    await user.selectOptions(screen.getByLabelText('구매 수량'), '2매')
    await user.click(screen.getByRole('button', { name: '조건 등록하기' }))

    expect(screen.getByRole('heading', { level: 1, name: '예약구매' })).toBeInTheDocument()
    expect(screen.getByText('진행 중인 예약구매 (3건)')).toBeInTheDocument()
    expect(screen.getByText('VIP석 / R석 · 2매 · 165,000원 이하')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: 테스트 실행해 실패 확인**

```bash
cd frontend && npm test src/pages/AgentPages.test.tsx
```

기대: FAIL — 두 페이지 모두 제목만 렌더링한다.

- [ ] **Step 3: `frontend/src/features/agents/AgentCard.tsx` 구현**

```tsx
import { won, type Agent } from '../../data/mockData'

const payModeLabel = {
  AUTO_PAY: '자동 결제 (AUTO_PAY)',
  NOTIFY_ONLY: '알림 전용 (NOTIFY_ONLY)',
} as const

export default function AgentCard({ agent }: { agent: Agent }) {
  const active = agent.status === 'ACTIVE'

  return (
    <article className="flex gap-4 rounded-md bg-surface p-4 shadow-sm">
      <img
        src={agent.poster}
        alt=""
        width={72}
        height={99}
        className="h-[99px] w-[72px] shrink-0 rounded-sm object-cover"
      />
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-bold text-ink">{agent.title}</h3>
          <span
            className={`shrink-0 rounded-pill px-2 py-0.5 text-xs font-semibold ${
              active ? 'bg-green-soft text-green-deep' : 'bg-soft text-muted'
            }`}
          >
            {active ? '매칭 대기' : '일시정지'}
          </span>
        </div>
        <p className="text-sm text-ink-secondary">{agent.conditionSummary}</p>
        <dl className="mt-auto flex flex-wrap gap-x-5 gap-y-1 text-xs">
          <div className="flex gap-1.5">
            <dt className="text-muted">구매 방식</dt>
            <dd className="font-semibold text-ink">{payModeLabel[agent.payMode]}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-muted">희망 상한</dt>
            <dd className="font-semibold text-ink">{won(agent.maxPrice)}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-muted">최근 탐지</dt>
            <dd className="font-semibold text-ink">{agent.lastSeen}</dd>
          </div>
        </dl>
      </div>
    </article>
  )
}
```

- [ ] **Step 4: `frontend/src/features/agents/AgentForm.tsx` 구현**

```tsx
import { useState } from 'react'
import type { AgentDraft, PayMode } from '../../data/mockData'

const quantities = ['1매', '2매', '3매', '4매']
const seatGrades = ['VIP석 / R석', 'S석 이상', '전체 등급']

const field =
  'min-h-[44px] rounded-md border border-line bg-surface px-3 text-base text-ink focus:border-green focus:outline-none'

export default function AgentForm({
  onSubmit,
}: {
  onSubmit: (draft: AgentDraft) => void
}) {
  const [title, setTitle] = useState('')
  const [quantityLabel, setQuantityLabel] = useState('1매')
  const [seatGrade, setSeatGrade] = useState('VIP석 / R석')
  const [maxPrice, setMaxPrice] = useState('150000')
  const [payMode, setPayMode] = useState<PayMode>('AUTO_PAY')
  const [error, setError] = useState('')

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) {
      setError('공연명을 입력해주세요.')
      return
    }
    const price = Number(maxPrice)
    if (!Number.isFinite(price) || price <= 0) {
      setError('상한가를 1원 이상으로 입력해주세요.')
      return
    }
    setError('')
    onSubmit({ title: title.trim(), quantityLabel, seatGrade, maxPrice: price, payMode })
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-md bg-surface p-5">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-ink">공연명 (KOPIS 연동)</span>
        <input
          className={field}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="예: 지킬앤하이드"
        />
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-ink">구매 수량</span>
        <select
          className={field}
          value={quantityLabel}
          onChange={(e) => setQuantityLabel(e.target.value)}
        >
          {quantities.map((q) => (
            <option key={q}>{q}</option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-ink">좌석 등급</span>
        <select
          className={field}
          value={seatGrade}
          onChange={(e) => setSeatGrade(e.target.value)}
        >
          {seatGrades.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-ink">
          최대 희망 단가 (1매당 상한선)
        </span>
        <input
          className={field}
          type="number"
          min={1}
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
        />
        <span className="text-xs text-muted">정가 이하 금액만 등록할 수 있어요.</span>
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold text-ink">구매 및 결제 방식</legend>
        {(
          [
            ['AUTO_PAY', '자동 결제 (AUTO_PAY)', '조건 충족 매물 발견 즉시 등록 카드로 자동 승인'],
            ['NOTIFY_ONLY', '알림 전용 (NOTIFY_ONLY)', '매칭 시 알림만 보내고 직접 결제'],
          ] as const
        ).map(([value, label, hint]) => (
          <label key={value} className="flex min-h-[44px] items-start gap-2.5 rounded-md bg-soft p-3">
            <input
              type="radio"
              name="payMode"
              value={value}
              checked={payMode === value}
              onChange={() => setPayMode(value)}
              className="mt-1 accent-[#0ea668]"
            />
            <span>
              <span className="block text-sm font-semibold text-ink">{label}</span>
              <span className="block text-xs text-muted">{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {error && (
        <p role="alert" className="text-sm font-semibold text-orange">
          {error}
        </p>
      )}

      <button
        type="submit"
        className="min-h-[52px] rounded-md bg-green text-base font-bold text-surface transition-colors hover:bg-green-deep"
      >
        조건 등록하기
      </button>
    </form>
  )
}
```

- [ ] **Step 5: `frontend/src/pages/AgentListPage.tsx` 교체**

```tsx
import { Link } from 'react-router'
import { useStore } from '../data/store'
import AgentCard from '../features/agents/AgentCard'

export default function AgentListPage() {
  const { agents } = useStore()

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-ink">예약구매</h1>
        <Link
          to="/agents/new"
          className="flex min-h-[44px] items-center rounded-md bg-green px-5 text-sm font-bold text-surface"
        >
          조건 직접 입력
        </Link>
      </div>
      <p className="text-sm text-muted">
        조건에 맞는 매물이 등록되면 GETIT이 대신 찾아 알려주거나 자동으로 결제해요.
      </p>
      <h2 className="text-sm font-semibold text-ink">
        진행 중인 예약구매 ({agents.length}건)
      </h2>
      {agents.length === 0 ? (
        <p className="rounded-md bg-surface p-8 text-center text-sm text-muted">
          등록된 예약구매 조건이 없어요.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {agents.map((agent) => (
            <AgentCard key={agent.id} agent={agent} />
          ))}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 6: `frontend/src/pages/AgentCreatePage.tsx` 교체**

```tsx
import { useNavigate } from 'react-router'
import { useStore } from '../data/store'
import AgentForm from '../features/agents/AgentForm'

export default function AgentCreatePage() {
  const { addAgent } = useStore()
  const navigate = useNavigate()

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold text-ink">예약구매 조건 설정</h1>
        <p className="mt-1 text-sm text-muted">원하는 티켓의 상세 조건을 설정해주세요.</p>
      </div>
      <AgentForm
        onSubmit={(draft) => {
          addAgent(draft)
          navigate('/agents')
        }}
      />
    </div>
  )
}
```

- [ ] **Step 7: 전체 테스트 통과 확인**

```bash
cd frontend && npm test
```

기대: PASS — 전체 스위트.

- [ ] **Step 8: 커밋**

```bash
git add frontend/src
git commit -m "feat(frontend): add reservation purchase list and condition form"
```

---

### Task 9: 최종 검증

**Files:**
- Modify: 검증 중 발견된 문제만 (없으면 코드 변경 없음)

**Interfaces:**
- Consumes: Task 1–8 전체
- Produces: 통과가 확인된 빌드·린트·테스트, 수동 반응형 확인 결과

- [ ] **Step 1: 전체 스위트·빌드·린트 실행**

```bash
cd frontend && npm test && npm run build && npm run lint
```

기대: 세 명령 모두 PASS. 실패하면 고치고 이 스텝을 다시 실행한다.

- [ ] **Step 2: 개발 서버 기동**

```bash
cd frontend && npm run dev
```

- [ ] **Step 3: 데스크톱 뷰포트(1280×800) 수동 확인**

브라우저에서 확인한다.

1. `/` — GNB가 보이고, 하단 탭은 보이지 않는다. 카드가 4열이다. 검색창에 `IU`를 입력하면 URL이 `/?q=IU`가 되고 카드가 하나 남는다.
2. 카드 클릭 → `/tickets/iu`. 포스터 열과 상세 열이 2열이다.
3. `안전결제로 구매하기` → `/trade/order-2`. 타임라인 1단계만 완료다.
4. `구매확정하기` → 문구가 `구매확정이 완료됐어요`로 바뀌고 4단계가 모두 완료, 버튼 자리에 `정산 완료`가 보인다.
5. `/agents` → 조건 2건. `조건 직접 입력` → 폼 제출 → 목록이 3건이 된다.
6. 새로고침하면 조건이 2건으로 돌아간다 (영속화하지 않음).

- [ ] **Step 4: 모바일 뷰포트(390×844) 수동 확인**

DevTools 디바이스 툴바에서 확인한다.

1. GNB가 사라지고 모바일 헤더 + 고정 하단 탭이 보인다.
2. 카드가 1열이고, 하단 탭이 마지막 카드를 가리지 않는다 (`pb-24`).
3. 티켓 상세가 1열이다.
4. 모든 버튼·입력·탭의 높이가 44px 이상이다.

- [ ] **Step 5: 키보드 접근성 확인**

`/`에서 Tab만으로 검색창 → 첫 카드 → ... → 하단 탭까지 도달하고, 카드에서 Enter로 상세로 이동하며, 포커스 링이 보이는지 확인한다.

- [ ] **Step 6: 커밋**

수정이 있었을 때만 커밋한다.

```bash
git add frontend
git commit -m "fix(frontend): address manual responsive and accessibility findings"
```
