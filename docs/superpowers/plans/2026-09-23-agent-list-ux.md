# 자동구매 목록 화면 개선 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 자동구매 목록을 진행 중/지난 탭으로 가르고, 카드에 포스터·조건 칩·남은 시간을 넣고, 조건 전체는 바텀시트로 펼치며, PC에서도 등록할 수 있게 한다.

**Architecture:** 화면 하나(`ApiAgentListPage`)와 그 화면이 쓰는 순수 함수 둘(`remaining`·`agentConditions`), 카드 컴포넌트 둘(`AgentRunningCard`·`AgentEndedCard`), 시트 하나(`AgentConditionSheet`)로 나눈다. 백엔드는 목록 응답의 `orderId`만 채운다. 기존 공용 부품(`TabBar`·`StatusPill`·`cardClass`·`PosterImage`·`Modal`)을 쓰고 새 디자인 토큰을 만들지 않는다.

**Tech Stack:** React 19 + react-router + Tailwind v4 + vitest/testing-library. 백엔드는 Spring Boot(Java 21) + JUnit/Testcontainers.

**Spec:** `docs/superpowers/specs/2026-09-23-agent-ux-design.md`

## Global Constraints

- 상태 어휘는 고정이며 확장 금지. `AgentStatus`는 `ACTIVE PAYMENT_PENDING DONE PAYMENT_FAILED PAYMENT_METHOD_INVALID CANCELLED EXPIRED` 일곱뿐이다.
- 화면 문구·`<title>`·워드마크에 `GETIT`을 쓰지 않는다. 브랜드는 `KETIT`이다.
- 사용자에게 보이는 기능 이름은 **자동구매**·**자동인하**·**임박 공연** 셋뿐이다(`frontend/CLAUDE.md`). `예약구매`·`역경매`·`더치옥션`·`라스트콜`을 새로 쓰지 않는다.
- 주요 버튼·링크는 모바일에서 최소 44px 터치 영역(`features/common/MOBILE_UI.md`).
- 색은 넷이고 각자 한 뜻이다 — 초록 `green-soft`/`brand-green` 정상·활성, 주황 `orange-700` 주의·임박, 빨강 `red-50`/`red-800` 오류, 회색 `soft`/`ink-secondary` 중립. **조건 칩에 초록을 쓰지 않는다.**
- **새 색 토큰을 만들지 않는다.** `index.css`의 `@theme`에 있는 것과 Tailwind 기본 팔레트만 쓴다. 앱이 이미 오류에 `text-red-800`을 쓰고 `danger` 버튼도 그 값이다(`features/common/buttonStyles.ts`).
- 날짜·시각 표기는 `features/common/datetime.ts`에서만 만든다. 화면에서 `toLocaleString`을 직접 부르지 않는다.
- 새 테스트는 소스 옆 `*.test.tsx`/`*.test.ts`에 둔다.
- 커밋 메시지는 Conventional Commits, 설명은 한국어, 끝에 마침표를 붙이지 않는다.
- 프론트 검증: `cd frontend && npx vitest run <파일>`, 전체는 `npx vitest run`, 타입은 `npx tsc --noEmit`, 린트는 `npm run lint`.
- 백엔드 검증: `cd backend && ./gradlew --no-daemon test --tests "<클래스>"`.

---

## File Structure

| 파일 | 책임 |
|---|---|
| `frontend/src/features/common/datetime.ts` (수정) | `remaining(iso, now)` 추가 — 남은 시간 문자열과 임박 여부 |
| `frontend/src/features/agents/agentConditions.ts` (생성) | 에이전트 → 조건 칩 배열·시트 행 배열로 변환하는 순수 함수 |
| `frontend/src/features/agents/AgentConditionSheet.tsx` (생성) | 조건 전체를 보여주는 바텀시트 |
| `frontend/src/features/agents/AgentRunningCard.tsx` (생성) | 진행 중 카드 |
| `frontend/src/features/agents/AgentEndedCard.tsx` (생성) | 지난 카드 |
| `frontend/src/pages/ApiAgentListPage.tsx` (수정) | 탭·등록 버튼·빈 상태·카드 조립 |
| `backend/.../agent/dto/AgentResponse.java` 외 (수정) | 목록 응답에 `orderId` 채우기 |

---

## Task 1: 남은 시간 포맷터

**Files:**
- Modify: `frontend/src/features/common/datetime.ts`
- Test: `frontend/src/features/common/datetime.test.ts`

**Interfaces:**
- Produces: `remaining(value: string | number | Date, now: number): { text: string; urgent: boolean; expired: boolean }`

- [ ] **Step 1: Write the failing test**

`frontend/src/features/common/datetime.test.ts`에 추가한다. 파일이 없으면 만들고 `import { remaining } from './datetime'`을 맨 위에 둔다.

```ts
import { describe, expect, it } from 'vitest'
import { remaining } from './datetime'

const NOW = Date.parse('2026-09-23T00:00:00+09:00')
const after = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString()

describe('remaining', () => {
  it('한 시간을 넘으면 시간과 분을 함께 적는다', () => {
    expect(remaining(after(192), NOW)).toEqual({ text: '3시간 12분 남음', urgent: false, expired: false })
  })

  it('한 시간 아래면 분만 적는다', () => {
    expect(remaining(after(42), NOW)).toEqual({ text: '42분 남음', urgent: false, expired: false })
  })

  it('정확히 60분은 시간 표기로 올라간다', () => {
    expect(remaining(after(60), NOW)).toEqual({ text: '1시간 0분 남음', urgent: false, expired: false })
  })

  // 10분 이하가 임박이다. 경계값을 양쪽에서 고정한다.
  it('10분은 임박이고 11분은 아니다', () => {
    expect(remaining(after(10), NOW).urgent).toBe(true)
    expect(remaining(after(11), NOW).urgent).toBe(false)
  })

  it('임박이어도 숫자를 덮지 않는다', () => {
    expect(remaining(after(8), NOW)).toEqual({ text: '8분 남음', urgent: true, expired: false })
  })

  it('지났으면 만료로 적는다', () => {
    expect(remaining(after(0), NOW)).toEqual({ text: '만료됨', urgent: false, expired: true })
    expect(remaining(after(-5), NOW)).toEqual({ text: '만료됨', urgent: false, expired: true })
  })

  // 초 단위는 버린다. 59초가 남아도 "1분 남음"이 아니라 "0분 남음"이 되지 않게 올림한다.
  it('남은 초는 올려서 분으로 센다', () => {
    expect(remaining(new Date(NOW + 30_000).toISOString(), NOW).text).toBe('1분 남음')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/features/common/datetime.test.ts`
Expected: FAIL — `remaining is not a function` 또는 import 오류

- [ ] **Step 3: Write minimal implementation**

`frontend/src/features/common/datetime.ts` 맨 아래에 붙인다.

```ts
/** 10분 이하를 임박으로 본다. 색만 바꾸고 숫자는 그대로 둔다. */
const URGENT_MINUTES = 10

/**
 * `3시간 12분 남음` — 만료까지 남은 시간.
 *
 * 분 단위를 유지한다. 반올림해서 `약 3시간`으로 뭉개면 최대 1시간까지 틀린 값이 되고,
 * 만료는 기회를 놓치는 마감이라 정확히 알고 싶은 정보다. 초는 쓰지 않는다 — 매초
 * 리렌더에 숫자가 떨려 읽기 어렵다.
 *
 * `now`를 인자로 받는다. 목록이 1분마다 한 번 올려 주는 값이며, 카드마다 시계를 두지 않는다.
 */
export function remaining(value: string | number | Date, now: number): {
  text: string
  urgent: boolean
  expired: boolean
} {
  const ms = new Date(value).getTime() - now
  if (ms <= 0) return { text: '만료됨', urgent: false, expired: true }

  // 올림이다. 30초가 남았는데 "0분 남음"이라고 적으면 이미 끝난 것처럼 보인다.
  const minutes = Math.ceil(ms / 60_000)
  const hours = Math.floor(minutes / 60)
  const text = hours > 0 ? `${hours}시간 ${minutes % 60}분 남음` : `${minutes}분 남음`
  return { text, urgent: minutes <= URGENT_MINUTES, expired: false }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/features/common/datetime.test.ts`
Expected: PASS (7 tests)

- [ ] **Step 5: Commit**

```bash
git add frontend/src/features/common/datetime.ts frontend/src/features/common/datetime.test.ts
git commit -m "feat(agents): 만료까지 남은 시간 포맷터"
```

---

## Task 2: 조건 → 칩·행 변환

**Files:**
- Create: `frontend/src/features/agents/agentConditions.ts`
- Test: `frontend/src/features/agents/agentConditions.test.ts`

**Interfaces:**
- Consumes: `AutomaticPurchase` (from `frontend/src/api/commerce.ts`)
- Produces:
  - `conditionChips(agent: AutomaticPurchase): string[]` — 카드에 쓰는 짧은 라벨. 앞의 둘이 가격·매수다
  - `conditionRows(agent: AutomaticPurchase): { label: string; value: string }[]` — 시트에 쓰는 라벨–값. 값이 없는 조건은 `제한 없음`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import type { AutomaticPurchase } from '../../api/commerce'
import { conditionChips, conditionRows } from './agentConditions'

const base: AutomaticPurchase = {
  id: 1, performanceId: 101, sessionId: null, maxUnitPrice: 120000, quantity: 2,
  paymentMethodId: 7, expiresAt: '2026-09-23T03:00:00+09:00', status: 'ACTIVE', version: 0,
  seatType: null, seatGrades: [], floors: [], maxFrontNumber: null, adjacentOnly: false,
  deliveryMethods: [], minSellerReviewScore: null,
  createdAt: '2026-09-23T00:00:00+09:00', orderId: null, payment: null,
}

describe('conditionChips', () => {
  it('가격과 매수를 맨 앞에 둔다', () => {
    expect(conditionChips(base).slice(0, 2)).toEqual(['120,000원 이하', '2매'])
  })

  it('조건이 없으면 회차만 덧붙인다', () => {
    expect(conditionChips(base)).toEqual(['120,000원 이하', '2매', '전체 회차'])
  })

  it('고른 조건만 칩이 된다', () => {
    const chips = conditionChips({
      ...base, seatType: 'RESERVED', seatGrades: ['VIP', 'R석'], floors: [1, 2],
      maxFrontNumber: 15, adjacentOnly: true, deliveryMethods: ['PIN'], minSellerReviewScore: 4,
    })
    expect(chips).toEqual([
      '120,000원 이하', '2매', '전체 회차', '지정석', 'VIP·R석', '1·2층',
      '앞번호 15 이하', '연석만', 'PIN', '★4.0 이상',
    ])
  })
})

describe('conditionRows', () => {
  it('고르지 않은 조건도 제한 없음으로 남긴다', () => {
    const rows = conditionRows(base)
    expect(rows).toContainEqual({ label: '좌석 등급', value: '제한 없음' })
    expect(rows).toContainEqual({ label: '판매자 평점', value: '제한 없음' })
  })

  it('가격과 매수는 항상 값이 있다', () => {
    const rows = conditionRows(base)
    expect(rows[0]).toEqual({ label: '장당 상한', value: '120,000원' })
    expect(rows[1]).toEqual({ label: '매수', value: '2매' })
  })

  it('연석은 매수 줄에 붙인다', () => {
    const rows = conditionRows({ ...base, adjacentOnly: true })
    expect(rows[1]).toEqual({ label: '매수', value: '2매 · 연석만' })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/features/agents/agentConditions.test.ts`
Expected: FAIL — 모듈을 찾을 수 없다

- [ ] **Step 3: Write minimal implementation**

```ts
import type { AutomaticPurchase } from '../../api/commerce'

const won = (value: number) => `${value.toLocaleString('ko-KR')}원`

const SEAT_TYPE: Record<string, string> = { RESERVED: '지정석', STANDING: '스탠딩' }
const DELIVERY: Record<string, string> = {
  PIN: 'PIN', ONSITE: '현장 전달', SHIPPING: '배송', OTHER: '직접 협의',
}

/**
 * 카드에 싣는 조건 칩. **가격과 매수가 앞의 둘이다** — 색을 쓰지 않고 순서와 굵기로만
 * 강조하므로 이 순서가 곧 우선순위다(설계 §3.3).
 *
 * 고르지 않은 조건은 칩을 만들지 않는다. 카드에서는 "제한 없음"을 아홉 번 적는 것보다
 * 없는 편이 읽힌다 — 전체 목록은 시트가 맡는다.
 */
export function conditionChips(agent: AutomaticPurchase): string[] {
  const chips = [`${won(agent.maxUnitPrice)} 이하`, `${agent.quantity}매`]
  chips.push(agent.sessionId === null ? '전체 회차' : `회차 #${agent.sessionId}`)
  if (agent.seatType) chips.push(SEAT_TYPE[agent.seatType] ?? agent.seatType)
  if (agent.seatGrades.length) chips.push(agent.seatGrades.join('·'))
  if (agent.floors.length) chips.push(`${agent.floors.join('·')}층`)
  if (agent.maxFrontNumber !== null) chips.push(`앞번호 ${agent.maxFrontNumber} 이하`)
  if (agent.adjacentOnly) chips.push('연석만')
  if (agent.deliveryMethods.length) chips.push(agent.deliveryMethods.map((m) => DELIVERY[m] ?? m).join('·'))
  if (agent.minSellerReviewScore !== null) chips.push(`★${agent.minSellerReviewScore.toFixed(1)} 이상`)
  return chips
}

/**
 * 시트에 싣는 라벨–값. **고르지 않은 조건도 남긴다** — 카드와 반대다. 시트는 "내가 뭘
 * 걸었나"를 확인하는 자리라, 빠진 줄이 있으면 안 정한 건지 못 본 건지 알 수 없다.
 */
export function conditionRows(agent: AutomaticPurchase): { label: string; value: string }[] {
  const none = '제한 없음'
  return [
    { label: '장당 상한', value: won(agent.maxUnitPrice) },
    { label: '매수', value: agent.adjacentOnly ? `${agent.quantity}매 · 연석만` : `${agent.quantity}매` },
    { label: '회차', value: agent.sessionId === null ? '전체 회차' : `회차 #${agent.sessionId}` },
    { label: '좌석 형태', value: agent.seatType ? (SEAT_TYPE[agent.seatType] ?? agent.seatType) : none },
    { label: '좌석 등급', value: agent.seatGrades.length ? agent.seatGrades.join(' · ') : none },
    { label: '층', value: agent.floors.length ? `${agent.floors.join(' · ')}층` : none },
    { label: '앞번호', value: agent.maxFrontNumber !== null ? `${agent.maxFrontNumber}번 이하` : none },
    { label: '거래방식', value: agent.deliveryMethods.length ? agent.deliveryMethods.map((m) => DELIVERY[m] ?? m).join(' · ') : none },
    { label: '판매자 평점', value: agent.minSellerReviewScore !== null ? `★ ${agent.minSellerReviewScore.toFixed(1)} 이상` : none },
  ]
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/features/agents/agentConditions.test.ts`
Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add frontend/src/features/agents/agentConditions.ts frontend/src/features/agents/agentConditions.test.ts
git commit -m "feat(agents): 자동구매 조건을 칩과 라벨-값으로 바꾸는 변환기"
```

---

## Task 3: 조건 바텀시트

**Files:**
- Create: `frontend/src/features/agents/AgentConditionSheet.tsx`
- Test: `frontend/src/features/agents/AgentConditionSheet.test.tsx`

**Interfaces:**
- Consumes: `conditionRows` (Task 2), `remaining` (Task 1), `Modal` (`features/common/Modal`)
- Produces: `<AgentConditionSheet open agent title expiresLabel onClose />`
  - `open: boolean`, `agent: AutomaticPurchase`, `title: string`, `expiresLabel: string`, `onClose: () => void`

- [ ] **Step 1: Write the failing test**

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AutomaticPurchase } from '../../api/commerce'
import AgentConditionSheet from './AgentConditionSheet'

const agent: AutomaticPurchase = {
  id: 1, performanceId: 101, sessionId: null, maxUnitPrice: 120000, quantity: 2,
  paymentMethodId: 7, expiresAt: '2026-09-23T03:00:00+09:00', status: 'ACTIVE', version: 0,
  seatType: 'RESERVED', seatGrades: ['VIP'], floors: [], maxFrontNumber: null,
  adjacentOnly: false, deliveryMethods: [], minSellerReviewScore: null,
  createdAt: '2026-09-23T00:00:00+09:00', orderId: null, payment: null,
}

describe('AgentConditionSheet', () => {
  it('조건 전체와 만료 시각을 함께 보여준다', () => {
    render(<AgentConditionSheet open agent={agent} title="인사이드 미" expiresLabel="2026. 9. 23. 오전 3:00" onClose={vi.fn()} />)
    expect(screen.getByText('인사이드 미')).toBeInTheDocument()
    expect(screen.getByText('120,000원')).toBeInTheDocument()
    expect(screen.getByText('지정석')).toBeInTheDocument()
    // 고르지 않은 조건도 남는다 — 층·앞번호·거래방식·평점 넷이 제한 없음이다.
    expect(screen.getAllByText('제한 없음')).toHaveLength(4)
    expect(screen.getByText('2026. 9. 23. 오전 3:00')).toBeInTheDocument()
  })

  it('닫혀 있으면 아무것도 그리지 않는다', () => {
    render(<AgentConditionSheet open={false} agent={agent} title="인사이드 미" expiresLabel="x" onClose={vi.fn()} />)
    expect(screen.queryByText('120,000원')).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/features/agents/AgentConditionSheet.test.tsx`
Expected: FAIL — 모듈을 찾을 수 없다

- [ ] **Step 3: Write minimal implementation**

```tsx
import type { AutomaticPurchase } from '../../api/commerce'
import Modal from '../common/Modal'
import { conditionRows } from './agentConditions'

/**
 * 자동구매 조건 전체. 카드는 칩 몇 개만 보여주고 나머지는 여기서 편다(설계 §3.2).
 *
 * 인라인으로 펼치지 않는 이유는 카드 높이가 변하면 아래 카드가 밀리고, 목록 가운데서
 * 누르면 보던 카드가 화면 밖으로 튀기 때문이다. `Modal`은 Radix라 포커스 가둠·Escape·
 * 배경 스크롤 잠금이 이미 들어 있고 데스크톱에서는 가운데 모달이 된다.
 */
export default function AgentConditionSheet({
  open, agent, title, expiresLabel, onClose,
}: {
  open: boolean
  agent: AutomaticPurchase
  title: string
  /** 만료 **시각**(절대값). 카드는 남은 시간만 보여주므로 확실히 알고 싶은 사람을 위해 여기 둔다. */
  expiresLabel: string
  onClose: () => void
}) {
  return (
    <Modal open={open} onClose={onClose} title="자동구매 조건" placement="bottom">
      <p className="mb-4 text-sm text-ink-secondary">{title}</p>
      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2.5 text-sm">
        <dt className="whitespace-nowrap text-ink-secondary">만료 시각</dt>
        <dd className="font-bold tabular-nums">{expiresLabel}</dd>
        {conditionRows(agent).map((row) => (
          <div key={row.label} className="contents">
            <dt className="whitespace-nowrap text-ink-secondary">{row.label}</dt>
            <dd className="font-bold tabular-nums">{row.value}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/features/agents/AgentConditionSheet.test.tsx`
Expected: PASS (2 tests)

`Modal`이 닫혔을 때 자식을 렌더하지 않는지 확인한다. 만약 두 번째 테스트가 실패하면 Radix가 `open=false`에서도 자식을 유지하는 것이므로, `{open && <dl>…</dl>}`로 감싸지 말고 테스트를 `expect(screen.queryByText('120,000원')).not.toBeVisible()`로 바꾼다 — 실제 동작을 테스트에 맞추지 않는다.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/features/agents/AgentConditionSheet.tsx frontend/src/features/agents/AgentConditionSheet.test.tsx
git commit -m "feat(agents): 자동구매 조건 전체를 여는 바텀시트"
```

---

## Task 4: 진행 중 카드

**Files:**
- Create: `frontend/src/features/agents/AgentRunningCard.tsx`
- Test: `frontend/src/features/agents/AgentRunningCard.test.tsx`

**Interfaces:**
- Consumes: `conditionChips` (Task 2), `remaining` (Task 1), `AgentConditionSheet` (Task 3), `StatusPill`·`cardClass` (`features/my/ui`), `PosterImage` (`features/common/PosterImage`), `Button` (`features/common/Button`)
- Produces: `<AgentRunningCard agent title posterUrl now busy onExtend onCancel />`
  - `now: number` — 목록이 1분마다 올려 주는 시각. 카드는 시계를 두지 않는다
  - `onExtend: () => void`, `onCancel: () => void`

- [ ] **Step 1: Write the failing test**

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { AutomaticPurchase } from '../../api/commerce'
import AgentRunningCard from './AgentRunningCard'

const NOW = Date.parse('2026-09-23T00:00:00+09:00')
const agent: AutomaticPurchase = {
  id: 1, performanceId: 101, sessionId: null, maxUnitPrice: 120000, quantity: 2,
  paymentMethodId: 7, expiresAt: new Date(NOW + 192 * 60_000).toISOString(),
  status: 'ACTIVE', version: 0, seatType: null, seatGrades: [], floors: [],
  maxFrontNumber: null, adjacentOnly: false, deliveryMethods: [], minSellerReviewScore: null,
  createdAt: '2026-09-23T00:00:00+09:00', orderId: null, payment: null,
}
const props = { agent, title: '인사이드 미', posterUrl: null, now: NOW, busy: false }

describe('AgentRunningCard', () => {
  it('제목·상태·조건 칩·남은 시간을 보여준다', () => {
    render(<AgentRunningCard {...props} onExtend={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByText('인사이드 미')).toBeInTheDocument()
    expect(screen.getByText('매칭 대기')).toBeInTheDocument()
    expect(screen.getByText('120,000원 이하')).toBeInTheDocument()
    expect(screen.getByText('3시간 12분 남음')).toBeInTheDocument()
  })

  it('카드 본문을 누르면 조건 시트가 열린다', async () => {
    const user = userEvent.setup()
    render(<AgentRunningCard {...props} onExtend={vi.fn()} onCancel={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /인사이드 미 자동구매 조건/ }))
    expect(await screen.findByText('자동구매 조건')).toBeInTheDocument()
  })

  // 액션은 본문 버튼 안이 아니라 옆에 있어야 한다. 중첩이면 브라우저가 렌더를 고쳐 버린다.
  // 취소는 되돌릴 수 없다. 색으로도 구분한다 — 앱의 danger 변형이 text-red-800이다.
  it('취소는 danger 변형이다', () => {
    render(<AgentRunningCard {...props} onExtend={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByRole('button', { name: '자동구매 취소' })).toHaveClass('text-red-800')
  })

  it('연장과 취소는 따로 눌린다', async () => {
    const onExtend = vi.fn(); const onCancel = vi.fn()
    const user = userEvent.setup()
    render(<AgentRunningCard {...props} onExtend={onExtend} onCancel={onCancel} />)
    await user.click(screen.getByRole('button', { name: '1시간 연장' }))
    expect(onExtend).toHaveBeenCalledOnce()
    expect(screen.queryByText('자동구매 조건')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '자동구매 취소' }))
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('결제 확인 중에는 조작할 수 없다고 말한다', () => {
    render(<AgentRunningCard {...props} agent={{ ...agent, status: 'PAYMENT_PENDING' }} onExtend={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByText('결제 확인 중')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '1시간 연장' })).not.toBeInTheDocument()
    expect(screen.getByText(/결제 결과가 나올 때까지/)).toBeInTheDocument()
  })

  it('10분 이하로 남으면 임박으로 표시한다', () => {
    render(<AgentRunningCard {...props} agent={{ ...agent, expiresAt: new Date(NOW + 8 * 60_000).toISOString() }} onExtend={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByText('8분 남음')).toHaveClass('text-orange-700')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/features/agents/AgentRunningCard.test.tsx`
Expected: FAIL — 모듈을 찾을 수 없다

- [ ] **Step 3: Write minimal implementation**

```tsx
import { useState } from 'react'
import type { AutomaticPurchase } from '../../api/commerce'
import PosterImage from '../common/PosterImage'
import Button from '../common/Button'
import { recordAt, remaining } from '../common/datetime'
import { StatusPill, cardClass } from '../my/ui'
import AgentConditionSheet from './AgentConditionSheet'
import { conditionChips } from './agentConditions'

const chipClass = 'rounded-pill bg-soft px-2 py-0.5 text-[11.5px] font-bold text-ink-secondary'
const leadChipClass = 'rounded-pill bg-soft px-2 py-0.5 text-[11.5px] font-extrabold text-ink tabular-nums'

/** 카드에 직접 싣는 칩 수. 넘치면 `+N`으로 접고 전체는 시트가 맡는다. */
const VISIBLE_CHIPS = 5

/**
 * 진행 중인 자동구매 한 건.
 *
 * <p><b>카드 본문이 버튼이고 액션 줄은 그 옆이다.</b> 안에 넣으면 `<button>` 중첩이라
 * 브라우저가 렌더를 고쳐 버린다. 옆에 두면 중첩이 아니고 44px 터치 영역·키보드·포커스가
 * 그대로 따라온다(설계 §3.2).
 */
export default function AgentRunningCard({
  agent, title, posterUrl, now, busy, onExtend, onCancel,
}: {
  agent: AutomaticPurchase
  title: string
  posterUrl: string | null
  /** 목록이 1분마다 올려 주는 시각. 카드마다 타이머를 두지 않는다. */
  now: number
  busy: boolean
  onExtend: () => void
  onCancel: () => void
}) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const left = remaining(agent.expiresAt, now)
  const chips = conditionChips(agent)
  const active = agent.status === 'ACTIVE'

  return (
    <article className={`${cardClass} grid gap-3`}>
      <button
        type="button"
        onClick={() => setSheetOpen(true)}
        aria-haspopup="dialog"
        aria-label={`${title} 자동구매 조건 보기`}
        className="grid w-full gap-3 rounded-sm text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-green-strong focus-visible:outline-offset-4"
      >
        <div className="flex min-w-0 gap-3">
          <PosterImage src={posterUrl} width={72} height={99} className="h-[99px] w-[72px] shrink-0 rounded-sm object-cover" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex items-start justify-between gap-2">
              <h3 className="truncate text-base font-bold text-ink">{title}</h3>
              <StatusPill on={active}>{active ? '매칭 대기' : '결제 확인 중'}</StatusPill>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {chips.slice(0, VISIBLE_CHIPS).map((chip, index) => (
                <span key={chip} className={index < 2 ? leadChipClass : chipClass}>{chip}</span>
              ))}
              {chips.length > VISIBLE_CHIPS && (
                <span className="rounded-pill border border-dashed border-line px-2 py-0.5 text-[11.5px] font-extrabold text-muted2">
                  +{chips.length - VISIBLE_CHIPS}
                </span>
              )}
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2 border-t border-line-subtle pt-2.5">
              <span className={`text-sm font-extrabold tabular-nums ${left.urgent ? 'text-orange-700' : 'text-ink'}`}>
                {left.text}
              </span>
              <span className="text-[11.5px] font-bold text-muted2">조건 전체 ›</span>
            </div>
          </div>
        </div>
      </button>
      {active ? (
        <div className="flex gap-2">
          <Button variant="secondary" disabled={busy} onClick={onExtend}>1시간 연장</Button>
          <Button variant="danger" disabled={busy} onClick={onCancel}>
            자동구매 취소
          </Button>
        </div>
      ) : (
        <p className="text-xs text-ink-secondary">결제 결과가 나올 때까지 조건을 바꿀 수 없어요.</p>
      )}
      <AgentConditionSheet
        open={sheetOpen}
        agent={agent}
        title={title}
        expiresLabel={recordAt(agent.expiresAt)}
        onClose={() => setSheetOpen(false)}
      />
    </article>
  )
}
```

`text-orange-700`·`text-muted2`가 Tailwind 토큰으로 없으면 `frontend/src/index.css`의 `@theme`에 이미 있는 이름으로 바꾼다. 확인: `grep -n "orange\|muted2" frontend/src/index.css`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/features/agents/AgentRunningCard.test.tsx`
Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add frontend/src/features/agents/AgentRunningCard.tsx frontend/src/features/agents/AgentRunningCard.test.tsx
git commit -m "feat(agents): 진행 중 자동구매 카드"
```

---

## Task 5: 지난 카드

**Files:**
- Create: `frontend/src/features/agents/AgentEndedCard.tsx`
- Test: `frontend/src/features/agents/AgentEndedCard.test.tsx`

**Interfaces:**
- Consumes: `conditionChips` (Task 2), `dayOnly` (`features/common/datetime`), `cardClass` (`features/my/ui`)
- Produces: `<AgentEndedCard agent title busy onRecreate />`

- [ ] **Step 1: Write the failing test**

```tsx
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { AutomaticPurchase } from '../../api/commerce'
import AgentEndedCard from './AgentEndedCard'

const agent: AutomaticPurchase = {
  id: 1, performanceId: 101, sessionId: null, maxUnitPrice: 4000, quantity: 1,
  paymentMethodId: 7, expiresAt: '2026-09-22T23:00:00+09:00', status: 'DONE', version: 0,
  seatType: null, seatGrades: [], floors: [], maxFrontNumber: null, adjacentOnly: false,
  deliveryMethods: [], minSellerReviewScore: null,
  createdAt: '2026-09-22T20:00:00+09:00', orderId: 555, payment: { state: 'PAID' },
}
const wrap = (node: React.ReactNode) => render(<MemoryRouter>{node}</MemoryRouter>)

describe('AgentEndedCard', () => {
  it('구매 완료는 주문으로 가는 길을 준다', () => {
    wrap(<AgentEndedCard agent={agent} title="인사이드 미" busy={false} onRecreate={vi.fn()} />)
    expect(screen.getByText('구매 완료')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '주문 보기' })).toHaveAttribute('href', '/trade/555')
  })

  // 만료 시각이 아니라 등록일이다. 끝난 건에 만료 예정 시각은 뜻이 없다.
  it('등록일을 보여준다', () => {
    wrap(<AgentEndedCard agent={agent} title="인사이드 미" busy={false} onRecreate={vi.fn()} />)
    expect(screen.getByText('2026. 9. 22.')).toBeInTheDocument()
  })

  // DONE은 AgentStatus.RECREATABLE에 없다. 주문이 아직 없으면 누를 것을 주지 않는다.
  it('구매 완료인데 주문이 아직 없으면 액션을 그리지 않는다', () => {
    wrap(<AgentEndedCard agent={{ ...agent, orderId: null }} title="인사이드 미" busy={false} onRecreate={vi.fn()} />)
    expect(screen.queryByRole('link', { name: '주문 보기' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '같은 조건으로 다시 등록' })).not.toBeInTheDocument()
  })

  it('결제 실패는 다시 등록하게 한다', () => {
    wrap(<AgentEndedCard agent={{ ...agent, status: 'PAYMENT_FAILED', orderId: null }} title="인사이드 미" busy={false} onRecreate={vi.fn()} />)
    expect(screen.getByText('결제 실패')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '같은 조건으로 다시 등록' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '주문 보기' })).not.toBeInTheDocument()
  })

  it.each([
    ['DONE', '구매 완료', 'bg-green-soft'],
    ['PAYMENT_FAILED', '결제 실패', 'bg-red-50'],
    ['PAYMENT_METHOD_INVALID', '결제수단 오류', 'bg-red-50'],
    ['EXPIRED', '만료됨', 'bg-soft'],
    ['CANCELLED', '취소됨', 'bg-soft'],
  ] as const)('%s 배지는 %s이고 색이 갈린다', (status, label, tone) => {
    wrap(<AgentEndedCard agent={{ ...agent, status, orderId: status === 'DONE' ? 555 : null }} title="인사이드 미" busy={false} onRecreate={vi.fn()} />)
    expect(screen.getByText(label)).toHaveClass(tone)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/features/agents/AgentEndedCard.test.tsx`
Expected: FAIL — 모듈을 찾을 수 없다

- [ ] **Step 3: Write minimal implementation**

```tsx
import { Link } from 'react-router'
import type { AutomaticPurchase } from '../../api/commerce'
import Button from '../common/Button'
import { buttonClass } from '../common/buttonStyles'
import { dayOnly } from '../common/datetime'
import { cardClass } from '../my/ui'
import { conditionChips } from './agentConditions'

const LABEL: Record<string, string> = {
  DONE: '구매 완료', PAYMENT_FAILED: '결제 실패', PAYMENT_METHOD_INVALID: '결제수단 오류',
  EXPIRED: '만료됨', CANCELLED: '취소됨',
}

/**
 * 색은 넷이고 각자 한 뜻이다(설계 §3.3). 초록 정상 · 빨강 오류 · 회색 중립.
 * 주황은 진행 중 카드의 임박 표시 전용이라 여기 없다.
 */
const TONE: Record<string, string> = {
  DONE: 'bg-green-soft text-brand-green',
  PAYMENT_FAILED: 'bg-red-50 text-red-800',
  PAYMENT_METHOD_INVALID: 'bg-red-50 text-red-800',
  EXPIRED: 'bg-soft text-ink-secondary',
  CANCELLED: 'bg-soft text-ink-secondary',
}

/**
 * 끝난 자동구매 한 건. 포스터 없이 높이를 절반으로 줄인다 — 훑어보고 다시 등록하거나
 * 주문으로 건너가는 자리다.
 *
 * <p><b>끝난 시각을 적지 않는다.</b> `agent.updated_at`은 DB에 있으나 API 응답에 없다.
 * 등록일로 대신한다 — 만료 예정 시각을 종결 카드에 박는 것보다 정직하다(설계 §3.5).
 */
export default function AgentEndedCard({
  agent, title, busy, onRecreate,
}: {
  agent: AutomaticPurchase
  title: string
  busy: boolean
  onRecreate: () => void
}) {
  const chips = conditionChips(agent).slice(0, 2)
  return (
    <article className={`${cardClass} grid gap-2.5`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="truncate text-sm font-bold text-ink">{title}</h3>
        <span className={`shrink-0 rounded-pill px-2 py-0.5 text-[11px] font-extrabold ${TONE[agent.status] ?? TONE.CANCELLED}`}>
          {LABEL[agent.status] ?? agent.status}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {chips.map((chip, index) => (
          <span key={chip} className={`rounded-pill bg-soft px-2 py-0.5 text-[11.5px] tabular-nums ${index === 0 ? 'font-extrabold text-ink' : 'font-bold text-ink-secondary'}`}>
            {chip}
          </span>
        ))}
        <span className="rounded-pill bg-soft px-2 py-0.5 text-[11.5px] font-bold tabular-nums text-ink-secondary">
          {dayOnly(agent.createdAt)}
        </span>
      </div>
      {/* DONE은 재생성 대상이 아니다(AgentStatus.RECREATABLE에 없다) — 주문이 아직 안 실려
          왔으면 액션을 그리지 않는다. 그리면 누를 때마다 409가 나는 죽은 버튼이 된다. */}
      {agent.status === 'DONE'
        ? agent.orderId !== null && <Link to={`/trade/${agent.orderId}`} className={buttonClass('secondary')}>주문 보기</Link>
        : <Button variant="secondary" disabled={busy} onClick={onRecreate}>같은 조건으로 다시 등록</Button>}
    </article>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/features/agents/AgentEndedCard.test.tsx`
Expected: PASS (9 tests)

- [ ] **Step 5: Commit**

```bash
git add frontend/src/features/agents/AgentEndedCard.tsx frontend/src/features/agents/AgentEndedCard.test.tsx
git commit -m "feat(agents): 지난 자동구매 카드"
```

---

## Task 6: 목록 화면 조립

**Files:**
- Modify: `frontend/src/pages/ApiAgentListPage.tsx`
- Test: `frontend/src/pages/ApiAgentListPage.test.tsx`

**Interfaces:**
- Consumes: `AgentRunningCard` (Task 4), `AgentEndedCard` (Task 5), `TabBar` (`features/my/ui`)

- [ ] **Step 1: Write the failing test**

기존 `ApiAgentListPage.test.tsx`의 `agent` 픽스처를 재사용하고 아래를 새로 추가한다.

```tsx
it('진행 중과 지난 것을 탭으로 가른다', async () => {
  vi.spyOn(tradeApi, 'automaticPurchases').mockResolvedValue({
    items: [{ ...agent, id: 1, status: 'ACTIVE' }, { ...agent, id: 2, status: 'EXPIRED' }],
    nextCursor: null, hasNext: false,
  })
  vi.spyOn(catalogApi, 'performance').mockResolvedValue({ id: 214, title: '레미제라블 내한공연' } as never)
  render(<MemoryRouter><ApiAgentListPage /></MemoryRouter>)

  expect(await screen.findByRole('button', { name: /진행 중/ })).toBeInTheDocument()
  expect(screen.getByText('매칭 대기')).toBeInTheDocument()
  expect(screen.queryByText('만료됨')).not.toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: /지난 자동구매/ }))
  expect(screen.getByText('만료됨')).toBeInTheDocument()
  expect(screen.queryByText('매칭 대기')).not.toBeInTheDocument()
})

it('탭을 URL에 남긴다', async () => {
  vi.spyOn(tradeApi, 'automaticPurchases').mockResolvedValue({ items: [{ ...agent, status: 'EXPIRED' }], nextCursor: null, hasNext: false })
  vi.spyOn(catalogApi, 'performance').mockResolvedValue({ id: 214, title: '레미제라블 내한공연' } as never)
  render(<MemoryRouter initialEntries={['/agents?tab=ended']}><ApiAgentListPage /></MemoryRouter>)
  expect(await screen.findByText('만료됨')).toBeInTheDocument()
})

it('취소는 확인을 거친다', async () => {
  const cancel = vi.spyOn(tradeApi, 'cancelAutomaticPurchase').mockResolvedValue(undefined as never)
  vi.spyOn(tradeApi, 'automaticPurchases').mockResolvedValue({ items: [{ ...agent, status: 'ACTIVE' }], nextCursor: null, hasNext: false })
  vi.spyOn(catalogApi, 'performance').mockResolvedValue({ id: 214, title: '레미제라블 내한공연' } as never)
  render(<MemoryRouter><ApiAgentListPage /></MemoryRouter>)

  // 카드 버튼과 모달 버튼의 이름이 달라야 getByRole이 중복으로 던지지 않는다.
  await userEvent.click(await screen.findByRole('button', { name: '자동구매 취소' }))
  expect(cancel).not.toHaveBeenCalled()
  await userEvent.click(await screen.findByRole('button', { name: '취소할게요' }))
  await waitFor(() => expect(cancel).toHaveBeenCalledOnce())
})

it('등록 버튼이 화면 안에 있다', async () => {
  vi.spyOn(tradeApi, 'automaticPurchases').mockResolvedValue({ items: [], nextCursor: null, hasNext: false })
  render(<MemoryRouter><ApiAgentListPage /></MemoryRouter>)
  // FAB은 md:hidden이라 PC에서 사라진다. 화면 안 버튼이 PC의 유일한 등록 경로다.
  expect(await screen.findAllByRole('link', { name: /자동구매 등록/ })).not.toHaveLength(0)
})

it('빈 목록에도 등록할 길을 준다', async () => {
  vi.spyOn(tradeApi, 'automaticPurchases').mockResolvedValue({ items: [], nextCursor: null, hasNext: false })
  render(<MemoryRouter><ApiAgentListPage /></MemoryRouter>)
  expect(await screen.findByRole('link', { name: '자동구매 등록하기' })).toHaveAttribute('href', '/agents/new')
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/pages/ApiAgentListPage.test.tsx`
Expected: FAIL — 탭 버튼이 없다

- [ ] **Step 3: Write minimal implementation**

`ApiAgentListPage.tsx`를 고친다. 핵심만 적는다.

```tsx
// import 추가
import { Link, useLocation, useSearchParams } from 'react-router'
import { TabBar, cardClass } from '../features/my/ui'
import AgentRunningCard from '../features/agents/AgentRunningCard'
import AgentEndedCard from '../features/agents/AgentEndedCard'

const RUNNING = new Set<AutomaticPurchase['status']>(['ACTIVE', 'PAYMENT_PENDING'])

// 컴포넌트 안
const [params, setParams] = useSearchParams()
const tab = params.get('tab') === 'ended' ? 'ended' : 'running'
const setTab = (next: string) => setParams(next === 'running' ? {} : { tab: next }, { replace: true })

// 1분에 한 번만 올린다. 카드마다 타이머를 두지 않는다(설계 §3.4).
const [now, setNow] = useState(() => Date.now())
useEffect(() => {
  const timer = window.setInterval(() => setNow(Date.now()), 60_000)
  return () => window.clearInterval(timer)
}, [])

const running = items.filter((item) => RUNNING.has(item.status))
const ended = items.filter((item) => !RUNNING.has(item.status))
const shown = tab === 'running' ? running : ended
```

그리고 본문을 이렇게 바꾼다.

```tsx
<div className="flex items-center justify-end">
  <h1 className="sr-only">자동구매 관리</h1>
  <Link className={buttonClass()} to="/agents/new">자동구매 등록</Link>
</div>
<TabBar
  active={tab}
  onSelect={setTab}
  tabs={[
    { id: 'running', label: '진행 중', count: running.length },
    { id: 'ended', label: '지난 자동구매', count: ended.length },
  ]}
/>
{shown.length === 0
  ? <div className={`${cardClass} grid justify-items-center gap-3 py-10 text-center`}>
      <p className="text-sm text-ink-secondary">
        {tab === 'running' ? '지금 기다리는 자동구매가 없어요.' : '끝난 자동구매가 없어요.'}
      </p>
      <Link className={buttonClass()} to="/agents/new">자동구매 등록하기</Link>
    </div>
  : <div className="grid gap-4 md:grid-cols-2">
      {shown.map((item) => {
        const title = titles[item.performanceId] ?? `공연 #${item.performanceId}`
        return RUNNING.has(item.status)
          ? <AgentRunningCard key={item.id} agent={item} title={title}
              posterUrl={posters[item.performanceId] ?? null} now={now} busy={busyId === item.id}
              onExtend={() => void mutate(item.id, 'extend')} onCancel={() => setCancelTarget(item)} />
          : <AgentEndedCard key={item.id} agent={item} title={title} busy={busyId === item.id}
              onRecreate={() => void mutate(item.id, 'recreate')} />
      })}
    </div>}
```

`posters`는 `titles`와 같은 방식으로 `catalogApi.performance` 응답의 `posterUrl`을 모아 둔다. 기존 `load()`의 `setTitles` 옆에 `setPosters(Object.fromEntries(performances.map((p) => [p.id, p.posterUrl])))`를 더한다.

`sm:grid-cols-2`를 `md:grid-cols-2`로 바꾼다(설계 §6).

**취소에 확인을 붙인다.** 지금은 `SwipeActionRow`가 실수 방지 역할을 했는데, 그것을 지우고
평범한 버튼으로 바꾸면 되돌릴 수 없는 동작이 한 번의 탭으로 실행된다. 확인 모달을 둔다.

```tsx
const [cancelTarget, setCancelTarget] = useState<AutomaticPurchase | null>(null)

<Modal open={cancelTarget !== null} onClose={() => setCancelTarget(null)} title="자동구매를 취소할까요?" placement="bottom">
  <p className="text-sm text-ink-secondary">취소하면 이 조건으로 더 이상 매물을 찾지 않아요. 같은 조건으로 다시 등록할 수 있어요.</p>
  <div className="mt-5 flex gap-2">
    <Button variant="secondary" onClick={() => setCancelTarget(null)}>그대로 두기</Button>
    <Button variant="danger" onClick={() => { const target = cancelTarget; setCancelTarget(null); if (target) void mutate(target.id, 'cancel') }}>
      취소할게요
    </Button>
  </div>
</Modal>
```

기존 `endedBecause`·`reasonFor`·`compensated`·`labels`·`terminal`·`won`은 카드로 옮겨 갔으므로 지운다. `SwipeActionRow` 사용도 지운다 — 취소는 카드 안 버튼이 맡는다.

- [ ] **Step 4: Run tests**

Run: `cd frontend && npx vitest run src/pages/ApiAgentListPage.test.tsx`
Expected: PASS. 기존 테스트 중 문구가 바뀐 것(`카드 승인이 거절돼`, 스와이프 취소)은 새 동작에 맞게 고친다 — 삭제하지 말고 같은 의도를 새 UI로 옮긴다.

Run: `cd frontend && npx tsc --noEmit && npm run lint`
Expected: 오류 0

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/ApiAgentListPage.tsx frontend/src/pages/ApiAgentListPage.test.tsx
git commit -m "feat(agents): 자동구매 목록을 진행 중과 지난 것으로 가르고 등록 버튼을 화면에 둔다"
```

---

## Task 7: 목록 응답의 orderId 채우기

**Files:**
- Modify: `backend/src/main/java/com/getit/order/OrderRepository.java`
- Modify: `backend/src/main/java/com/getit/agent/AgentService.java`
- Modify: `backend/src/main/java/com/getit/agent/dto/AgentResponse.java`
- Test: `backend/src/test/java/com/getit/agent/AgentApiTest.java`

**Interfaces:**
- Produces: 목록 응답의 `items[].orderId`가 `status = DONE`인 건에서 non-null

- [ ] **Step 1: Write the failing test**

`AgentApiTest`에 추가한다. 기존 목록 테스트(`목록은 본인 것만 주고 상태로 거를 수 있다`)의 픽스처 만드는 방식을 그대로 따른다.

```java
@Test
@DisplayName("목록의 DONE 에이전트는 orderId를 싣는다")
void listCarriesOrderIdForDone() throws Exception {
    long agentId = insertAgent(AgentStatus.DONE);
    long orderId = insertOrderFor(agentId);

    mockMvc.perform(get("/api/automatic-purchases")
                    .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items[?(@.id == %d)].orderId".formatted(agentId)).value((int) orderId));
}
```

`insertOrderFor`가 없으면 기존 테스트가 주문을 만드는 방식을 찾아 같은 헬퍼를 쓴다.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && ./gradlew --no-daemon test --tests "com.getit.agent.AgentApiTest"`
Expected: FAIL — `orderId`가 null

- [ ] **Step 3: Write minimal implementation**

`OrderRepository`에 추가:

```java
/** 에이전트 목록 응답의 주문 id. 한 건씩 읽으면 N+1이 된다. */
List<Order> findByAgentIdIn(Collection<Long> agentIds);
```

`AgentService.list`에서 결제 요약과 같은 방식으로 주문도 일괄 조회한다.

```java
List<Long> ids = items.stream().map(Agent::getId).toList();
Map<Long, AgentPaymentSummary> payments = paymentRepository.findByAgentIdIn(ids).stream()
        .collect(Collectors.toMap(Payment::getAgentId, AgentPaymentSummary::listItem));
Map<Long, Long> orders = orderRepository.findByAgentIdIn(ids).stream()
        .collect(Collectors.toMap(Order::getAgentId, Order::getId));
List<AgentResponse> mapped = items.stream()
        .map(agent -> AgentResponse.listItem(agent, payments.get(agent.getId()), orders.get(agent.getId())))
        .toList();
```

`AgentResponse.listItem`이 `orderId`를 받도록 시그니처를 바꾼다. `build`의 기존 불변식(`status = DONE`일 때만 non-null)은 그대로 둔다 — 그 조건이 `DONE`이 아닌 에이전트의 주문을 걸러 준다.

```java
public static AgentResponse listItem(Agent agent, AgentPaymentSummary payment, Long orderId) {
    return build(agent, null, null, orderId, payment, false);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && ./gradlew --no-daemon test --tests "com.getit.agent.AgentApiTest"`
Expected: PASS

Run: `cd backend && ./gradlew --no-daemon cleanTest test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 5: Commit**

```bash
git add backend/src
git commit -m "fix(agents): 목록 응답에 주문 id를 채운다"
```

---

## Task 8: 문서 갱신과 실제 화면 확인

**Files:**
- Modify: `frontend/CLAUDE.md`

- [ ] **Step 1: `frontend/CLAUDE.md` 갱신**

"화면 위계와 진입점" 절 아래에 자동구매 화면 구조를 적는다.

```markdown
**자동구매 화면(`/agents`)은 탭 둘이다** — `진행 중`(ACTIVE·PAYMENT_PENDING)과
`지난 자동구매`(그 외). 탭은 `?tab=ended`로 URL에 남긴다. 등록은 **화면 우상단 버튼**과
빈 목록 CTA로 들어간다. FAB(`+ 자동구매`)은 그대로 두되 `md:hidden`이라 PC에서는 보이지
않으므로, 화면 안 버튼이 PC의 유일한 등록 경로다(2026-09-23 결정).
```

- [ ] **Step 2: 실제 화면 확인**

```bash
cd frontend && npx vite
```

로그인한 뒤 `/agents`를 연다. 모바일 393px와 데스크톱 1280px에서 각각 확인한다.

확인 목록:
- 진행 중 탭에 포스터·조건 칩·남은 시간이 보인다
- 카드를 누르면 시트가 열리고 조건 9줄과 만료 시각이 보인다
- 연장·취소 버튼은 시트를 열지 않는다
- 지난 탭에서 구매 완료 카드에 `주문 보기`가 있다
- PC 1280px에서 우상단 `자동구매 등록` 버튼이 보이고 카드가 두 열이다

- [ ] **Step 3: 전체 검증**

```bash
cd frontend && npx vitest run && npx tsc --noEmit && npm run lint
cd ../backend && ./gradlew --no-daemon cleanTest test
```

- [ ] **Step 4: Commit**

```bash
git add frontend/CLAUDE.md
git commit -m "docs(frontend): 자동구매 화면의 탭 구조와 등록 진입점을 적는다"
```

---

## 이어지는 계획

이 계획은 목록 화면만 다룬다. 스펙의 나머지는 각자 계획으로 나눈다 — 셋 다 따로 배포해도 동작한다.

- **계획 2 — 등록 폼 단계형**(스펙 §4): 6단계, 건너뛰기, 확인 단계의 자동 청구 경고. 조건 5개를 새로 받게 되므로 이 계획의 `conditionChips`가 비로소 칩 10개를 만든다
- **계획 3 — 구매 관리 연동**(스펙 §2.2·2.3): 탭 이름을 `진행 중 · 지난 거래 · 가격제안`으로 바꾸고 `자동구매 감시 중 N건` 줄을 되살린다
