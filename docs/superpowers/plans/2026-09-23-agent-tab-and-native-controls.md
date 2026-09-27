# 자동구매 탭을 등록 폼으로 · OS 기본 컨트롤 제거 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 하단 탭 `자동구매`가 목록이 아니라 **등록 폼**으로 가고(판매와 같은 패턴), 목록은 구매 관리의 탭 하나가 되며, 자동구매 등록 폼에서 OS 기본 드롭다운·달력을 앱 컨트롤로 바꾼다.

**Architecture:** 라우트 이동이 먼저다 — `/agents`가 등록 폼이 되고 목록은 `/my/purchases?tab=agents`로 들어간다. 그다음 `ChoiceChips`를 `features/common`으로 올려 앱 전역 부품으로 만들고, 목록이 긴 선택(결제수단)을 위한 `PickerField`를 기존 `Modal` 위에 얹는다. **새 의존성을 추가하지 않는다.**

**Tech Stack:** React 19 + react-router + Tailwind v4 + vitest. 백엔드는 알림 경로 문자열만 바뀐다.

**Spec:** `docs/superpowers/specs/2026-09-23-agent-ux-design.md` (§2.1 개정 — 아래 "스펙에서 달라지는 것" 참조)

## Global Constraints

- **새 npm 의존성을 추가하지 않는다.** 앱에 있는 `@radix-ui/react-dialog`(=`features/common/Modal`)와 기존 칩·타일 부품만 쓴다.
- 사용자에게 보이는 기능 이름은 **자동구매 · 자동인하 · 임박 공연** 셋뿐. `예약구매` · `역경매` · `더치옥션` · `라스트콜` · `GETIT` 금지.
- 상태 어휘는 고정이며 확장 금지.
- 새 색 토큰을 만들지 않는다. `frontend/src/index.css`의 `@theme` 토큰과 Tailwind 기본 팔레트만.
- 날짜·시각 표기는 `features/common/datetime.ts`에서만 만든다.
- 주요 버튼·링크는 모바일 최소 44px 터치 영역(`features/common/MOBILE_UI.md`).
- 화면별 크롬은 `AppShell.tsx`의 `chromeByRoute` 한 곳에만 둔다. 새 라우트를 추가하면 그 표에 줄을 넣는다.
- 탭 상태는 URL이 정본이다(`?tab=`).
- 커밋 메시지는 Conventional Commits, 한국어 설명, 끝에 마침표 없음. 끝에 `Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>`.
- 검증: `cd frontend && npx vitest run`(전체), `npx tsc --noEmit`, `npm run lint`. 백엔드는 `cd backend && ./gradlew --no-daemon cleanTest test`.

## 스펙에서 달라지는 것

원 스펙 §2.1은 자동구매 화면을 "진행 중 · 지난 자동구매 두 탭을 가진 목록"으로 정했다. 실제로 띄워 보니 **등록 버튼이 화면에 둘**(우상단 + FAB), 빈 목록이면 셋이었고, 사용자가 원래 말한 그림(`자동구매 탭 = 지금 돌아가는 것 + 등록`)과도 어긋났다.

판매가 이미 그 답을 갖고 있다 — **하단 탭 `판매`는 `/sell` 등록 폼으로 바로 가고, 관리는 `MY > 판매 관리`에 있다.** 자동구매도 같게 만든다.

| | 지금 | 바뀜 |
|---|---|---|
| 하단 탭 `자동구매` | `/agents` 목록 | `/agents` **등록 폼** |
| 목록 | `/agents` | `/my/purchases?tab=agents` |
| 등록 진입점 | 우상단 버튼 + FAB(+빈 상태 CTA) | **하단 탭 하나** |
| FAB `+ 자동구매` | 있음 | **제거** |

§9의 "같은 PR" 범위도 이 계획이 흡수한다 — 구매 관리 탭이 여기서 바뀌기 때문이다.

---

## File Structure

| 파일 | 책임 |
|---|---|
| `frontend/src/features/common/ChoiceChips.tsx` (생성) | `sellControls`에서 올린 앱 전역 칩 선택. `chipClass`도 함께 |
| `frontend/src/features/sell/sellControls.tsx` (수정) | 올라간 둘을 재수출해 판매 등록이 그대로 동작 |
| `frontend/src/features/common/PickerField.tsx` (생성) | 목록이 긴 단일 선택. `Modal`(bottom) 위의 시트 |
| `frontend/src/pages/ApiAgentCreatePage.tsx` (수정) | select 둘·datetime-local 하나 제거 |
| `frontend/src/App.tsx` (수정) | `/agents` → 등록 폼, `/agents/new` → 리다이렉트 |
| `frontend/src/AppShell/AppShell.tsx` (수정) | `chromeByRoute` 갱신 |
| `frontend/src/AppShell/AiChatbotFab.tsx` (수정) | `+ 자동구매` 제거 |
| `frontend/src/AppShell/navActive.ts` (수정) | 탭 활성 판정 |
| `frontend/src/pages/my/PurchaseHistoryPage.tsx` (수정) | `자동구매` 탭 추가 |
| `backend/.../{AgentExpiryService,ApprovalCompensationService,PaymentFinalizer}.java` (수정) | 알림 경로 |

---

## Task 1: `ChoiceChips`를 앱 전역 부품으로 올린다

**Files:**
- Create: `frontend/src/features/common/ChoiceChips.tsx`
- Modify: `frontend/src/features/sell/sellControls.tsx`
- Test: `frontend/src/features/common/ChoiceChips.test.tsx`

**Interfaces:**
- Produces: `ChoiceChips<T extends string>({ options: ReadonlyArray<readonly [T, string]>, value: T | T[], onToggle: (next: T) => void, multiple?: boolean })`, `chipClass(on: boolean): string`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import ChoiceChips from './ChoiceChips'

const options = [['RESERVED', '지정석'], ['STANDING', '스탠딩']] as const

describe('ChoiceChips', () => {
  it('단일 선택은 radiogroup이고 고른 것만 checked다', () => {
    render(<ChoiceChips options={options} value="RESERVED" onToggle={vi.fn()} />)
    expect(screen.getByRole('radiogroup')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '지정석' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: '스탠딩' })).toHaveAttribute('aria-checked', 'false')
  })

  it('복수 선택은 group이고 pressed로 표시한다', () => {
    render(<ChoiceChips multiple options={options} value={['RESERVED']} onToggle={vi.fn()} />)
    expect(screen.getByRole('group')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /지정석/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('누르면 그 값을 넘긴다', async () => {
    const onToggle = vi.fn()
    render(<ChoiceChips options={options} value="RESERVED" onToggle={onToggle} />)
    await userEvent.click(screen.getByRole('radio', { name: '스탠딩' }))
    expect(onToggle).toHaveBeenCalledWith('STANDING')
  })

  // MOBILE_UI.md: 주요 버튼은 최소 44px
  it('칩은 44px 터치 영역을 지킨다', () => {
    render(<ChoiceChips options={options} value="RESERVED" onToggle={vi.fn()} />)
    expect(screen.getByRole('radio', { name: '지정석' })).toHaveClass('min-h-11')
  })
})
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd frontend && npx vitest run src/features/common/ChoiceChips.test.tsx`
Expected: FAIL — 모듈을 찾을 수 없다

- [ ] **Step 3: 옮긴다**

`features/sell/sellControls.tsx`에 있는 `chipClass`와 `ChoiceChips`를 **그대로** `features/common/ChoiceChips.tsx`로 옮긴다. 구현을 바꾸지 않는다 — 판매 등록이 쓰는 동작이 달라지면 안 된다. `CheckIcon` import 경로만 새 위치에 맞춘다.

`ChoiceChips`를 default export로 두고 `chipClass`는 named export로 함께 내보낸다.

`sellControls.tsx`에서는 정의를 지우고 재수출한다.

```ts
export { default as ChoiceChips, chipClass } from '../common/ChoiceChips'
```

이렇게 두면 `ListingEditor`의 기존 import(`from './sellControls'`)를 건드리지 않아도 된다 — 이 태스크는 판매 등록을 바꾸지 않는다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd frontend && npx vitest run src/features/common/ChoiceChips.test.tsx src/features/sell`
Expected: 새 테스트 4개 PASS, 판매 등록 기존 테스트 전부 PASS

- [ ] **Step 5: 커밋**

```bash
git add frontend/src/features/common/ChoiceChips.tsx frontend/src/features/common/ChoiceChips.test.tsx frontend/src/features/sell/sellControls.tsx
git commit -m "refactor(common): 칩 선택을 판매 전용에서 앱 전역 부품으로 올린다"
```

---

## Task 2: `PickerField` — 목록이 긴 단일 선택

칩으로 감당되지 않는 선택(결제수단처럼 항목이 길고 부가 정보가 붙는 것)을 위한 것이다. OS 드롭다운 대신 앱의 `Modal`을 쓴다.

**Files:**
- Create: `frontend/src/features/common/PickerField.tsx`
- Test: `frontend/src/features/common/PickerField.test.tsx`

**Interfaces:**
- Consumes: `features/common/Modal` (`{ open, onClose, title, children, placement }`)
- Produces:
```ts
type PickerOption = { value: string; label: string; sub?: string }
PickerField({ label, placeholder, value, options, onPick, sheetTitle }: {
  label: string
  placeholder: string
  value: string
  options: PickerOption[]
  onPick: (next: string) => void
  sheetTitle: string
})
```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import PickerField from './PickerField'

const options = [
  { value: '7', label: '신한 자동결제', sub: '100576******8098' },
  { value: '8', label: '국민 카드', sub: '112233******4455' },
]
const props = { label: '자동결제 카드', placeholder: '카드를 선택하세요', options, sheetTitle: '카드 선택' }

describe('PickerField', () => {
  it('고르기 전에는 placeholder를 보여준다', () => {
    render(<PickerField {...props} value="" onPick={vi.fn()} />)
    expect(screen.getByRole('button', { name: /자동결제 카드/ })).toHaveTextContent('카드를 선택하세요')
  })

  it('고른 뒤에는 그 라벨과 부가 정보를 보여준다', () => {
    render(<PickerField {...props} value="7" onPick={vi.fn()} />)
    const trigger = screen.getByRole('button', { name: /자동결제 카드/ })
    expect(trigger).toHaveTextContent('신한 자동결제')
    expect(trigger).toHaveTextContent('100576******8098')
  })

  it('눌러서 시트를 열고 고르면 값을 넘기고 시트가 닫힌다', async () => {
    const onPick = vi.fn()
    const user = userEvent.setup()
    render(<PickerField {...props} value="" onPick={onPick} />)
    await user.click(screen.getByRole('button', { name: /자동결제 카드/ }))
    await user.click(await screen.findByRole('button', { name: /국민 카드/ }))
    expect(onPick).toHaveBeenCalledWith('8')
    expect(screen.queryByText('카드 선택')).not.toBeInTheDocument()
  })

  // 네이티브 select를 걷어내는 것이 이 부품의 목적이다. 하나라도 남으면 OS UI가 다시 뜬다.
  it('네이티브 select를 쓰지 않는다', () => {
    const { container } = render(<PickerField {...props} value="" onPick={vi.fn()} />)
    expect(container.querySelector('select')).toBeNull()
  })

  it('트리거는 44px 터치 영역을 지킨다', () => {
    render(<PickerField {...props} value="" onPick={vi.fn()} />)
    expect(screen.getByRole('button', { name: /자동결제 카드/ })).toHaveClass('min-h-12')
  })
})
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd frontend && npx vitest run src/features/common/PickerField.test.tsx`
Expected: FAIL — 모듈을 찾을 수 없다

- [ ] **Step 3: 구현한다**

```tsx
import { useState } from 'react'
import Modal from './Modal'

export type PickerOption = { value: string; label: string; sub?: string }

/**
 * 목록이 긴 단일 선택. **네이티브 `<select>`를 쓰지 않는다.**
 *
 * <p>OS 드롭다운은 플랫폼마다 생김새가 다르고(iOS는 휠, 안드로이드는 전체 화면, 데스크톱은
 * 작은 목록) 앱의 나머지와 따로 논다. 부가 정보(마스킹된 카드번호 같은)를 한 줄 더 보여줄
 * 방법도 없다. 앱이 이미 가진 `Modal`(Radix)을 쓰면 포커스 가둠·Escape·배경 스크롤 잠금이
 * 따라오고 데스크톱에서는 가운데 모달이 된다.
 *
 * <p>선택지가 짧고 라벨이 한 단어면 `ChoiceChips`가 낫다 — 한 번의 탭으로 끝난다.
 */
export default function PickerField({
  label, placeholder, value, options, onPick, sheetTitle,
}: {
  label: string
  placeholder: string
  value: string
  options: PickerOption[]
  onPick: (next: string) => void
  sheetTitle: string
}) {
  const [open, setOpen] = useState(false)
  const picked = options.find((option) => option.value === value)

  return (
    <div className="grid min-w-0 gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={label}
        className="flex min-h-12 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-line bg-surface px-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-green-strong focus-visible:outline-offset-2"
      >
        <span className="min-w-0">
          {picked
            ? <>
                <span className="block truncate text-base text-ink">{picked.label}</span>
                {picked.sub && <span className="block truncate text-xs text-ink-secondary tabular-nums">{picked.sub}</span>}
              </>
            : <span className="block truncate text-base text-ink-secondary">{placeholder}</span>}
        </span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 shrink-0 text-ink-secondary" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={sheetTitle} placement="bottom">
        <ul className="grid gap-2">
          {options.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                onClick={() => { onPick(option.value); setOpen(false) }}
                aria-current={option.value === value || undefined}
                className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-md border px-4 text-left ${option.value === value ? 'border-ink bg-soft' : 'border-line bg-surface'}`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-base font-bold text-ink">{option.label}</span>
                  {option.sub && <span className="block truncate text-xs text-ink-secondary tabular-nums">{option.sub}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </div>
  )
}
```

- [ ] **Step 4: 통과를 확인한다**

Run: `cd frontend && npx vitest run src/features/common/PickerField.test.tsx`
Expected: PASS (5 tests)

- [ ] **Step 5: 커밋**

```bash
git add frontend/src/features/common/PickerField.tsx frontend/src/features/common/PickerField.test.tsx
git commit -m "feat(common): 네이티브 드롭다운을 대신하는 선택 시트"
```

---

## Task 3: 등록 폼에서 OS 기본 컨트롤 셋을 걷어낸다

**Files:**
- Modify: `frontend/src/pages/ApiAgentCreatePage.tsx`
- Test: `frontend/src/pages/ApiAgentPages.test.tsx`

**Interfaces:**
- Consumes: `ChoiceChips` (Task 1), `PickerField` (Task 2)

**바꾸는 셋** (현재 `ApiAgentCreatePage.tsx:143-146`):

1. **자동결제 카드** `<select>` → `PickerField`. `label="자동결제 카드"`, `placeholder="카드를 선택하세요"`, `sheetTitle="자동결제 카드 선택"`, 옵션은 `{ value: String(method.id), label: method.alias, sub: method.maskedNumber }`.
2. **좌석 형태** `<select>` → `ChoiceChips`. 옵션 `[['', '제한 없음'], ['RESERVED', '지정석'], ['STANDING', '스탠딩']]`. 기존 `onChange`의 부수효과(지정석이 아니면 `adjacentOnly`를 끈다)를 `onToggle`로 그대로 옮긴다.
3. **만료 시각** `datetime-local` **제거**. 칩만 남기되 `ChoiceChips`로 바꾸고 선택 상태가 보이게 한다. 값은 분 단위 문자열(`'10' | '30' | '60' | '180'`)로 들고, 제출 시각에 `futureLocal(Number(value))`로 환산한다. 칩 아래에 `recordAt`으로 만료 시각을 한 줄 안내한다.

**주의 — 지금 칩은 선택 상태를 보여주지 않는다.** 네 개 중 어느 것을 눌렀는지 화면에 표시가 없어서, 사용자는 자기가 3시간을 골랐는지 알 수 없다. `ChoiceChips`로 바꾸면 그게 해결된다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`ApiAgentPages.test.tsx`의 기존 `pickPerformance` 헬퍼 옆에 둔다.

```tsx
it('OS 기본 드롭다운과 달력을 쓰지 않는다', async () => {
  vi.spyOn(tradeApi, 'paymentMethods').mockResolvedValue({ items: [method], nextCursor: null, hasNext: false } as never)
  const { container } = render(<MemoryRouter><ApiAgentCreatePage /></MemoryRouter>)
  await screen.findByLabelText('공연 검색')
  expect(container.querySelector('select')).toBeNull()
  expect(container.querySelector('input[type="datetime-local"]')).toBeNull()
})

it('기다릴 시간을 고르면 그 선택이 화면에 남는다', async () => {
  vi.spyOn(tradeApi, 'paymentMethods').mockResolvedValue({ items: [method], nextCursor: null, hasNext: false } as never)
  const user = userEvent.setup()
  render(<MemoryRouter><ApiAgentCreatePage /></MemoryRouter>)
  await screen.findByLabelText('공연 검색')
  await user.click(screen.getByRole('radio', { name: '3시간' }))
  expect(screen.getByRole('radio', { name: '3시간' })).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByRole('radio', { name: '1시간' })).toHaveAttribute('aria-checked', 'false')
})
```

기존 등록 테스트의 `await user.selectOptions(screen.getByLabelText('자동결제 카드'), '7')`는 더 이상 성립하지 않는다. `PickerField`를 여는 흐름으로 옮긴다 — 지우지 않는다.

```tsx
async function pickCard(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '자동결제 카드' }))
  await user.click(await screen.findByRole('button', { name: /신한 자동결제/ }))
}
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd frontend && npx vitest run src/pages/ApiAgentPages.test.tsx`
Expected: FAIL — `select`가 아직 있다

- [ ] **Step 3: 구현한다**

위 셋을 바꾼다. `futureLocal`은 그대로 쓰되 상태가 분 단위 문자열로 바뀌므로 제출 직전에 환산한다. `expiresAt` 상태 이름을 `waitMinutes`로 바꿔 무엇을 들고 있는지 드러낸다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd frontend && npx vitest run src/pages/ApiAgentPages.test.tsx && npx tsc --noEmit && npm run lint`
Expected: 전부 PASS, 오류 0

- [ ] **Step 5: 커밋**

```bash
git add frontend/src/pages/ApiAgentCreatePage.tsx frontend/src/pages/ApiAgentPages.test.tsx
git commit -m "feat(agents): 자동구매 등록에서 OS 드롭다운과 달력을 걷어낸다"
```

---

## Task 4: 라우트를 옮긴다 — `/agents`가 등록 폼이 된다

**Files:**
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/AppShell/AppShell.tsx`
- Modify: `frontend/src/AppShell/navActive.ts`
- Modify: `frontend/src/AppShell/AiChatbotFab.tsx`
- Test: `frontend/src/AppShell/chromeByRoute.test.ts`, `frontend/src/AppShell/AppShell.test.tsx`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`AppShell.test.tsx`에 추가한다. 기존 `renderAt` 헬퍼를 쓴다.

```tsx
it('자동구매 탭은 등록 폼으로 간다', () => {
  renderAt('/agents')
  expect(screen.getByRole('heading', { name: '자동구매 등록' })).toBeInTheDocument()
})

it('옛 /agents/new 링크는 /agents로 보낸다', () => {
  renderAt('/agents/new')
  expect(screen.getByRole('heading', { name: '자동구매 등록' })).toBeInTheDocument()
})

// 탭 자체가 등록이므로 FAB에 등록 버튼을 또 두지 않는다.
it('자동구매 화면에 + 자동구매 FAB이 없다', () => {
  renderAt('/agents')
  expect(screen.queryByRole('link', { name: '자동구매 등록' })).not.toBeInTheDocument()
})
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd frontend && npx vitest run src/AppShell`
Expected: FAIL

- [ ] **Step 3: 구현한다**

`App.tsx`:

```tsx
<Route path="/agents" element={USE_REAL_API ? <ApiAgentCreatePage /> : <AgentCreatePage />} />
<Route path="/agents/new" element={<Navigate to="/agents" replace />} />
```

목록 라우트(`ApiAgentListPage`)는 여기서 지운다 — Task 5가 구매 관리 안에서 다시 쓴다.

`AiChatbotFab.tsx`: `onAgentList` 분기와 `+ 자동구매` `<Link>`를 통째로 지운다. FAB은 이제 AI 챗봇 하나뿐이고 `inset-x-4 justify-between`도 `right-4`로 되돌린다.

`navActive.ts`: `'/agents': ['/agents', '/reverse']`에 `/my/purchases`를 넣지 않는다 — 구매 관리는 `마이페이지` 탭이 활성이어야 한다.

`AppShell.tsx`의 `chromeByRoute`: `/agents`가 이제 폼이므로 백바 제목을 `자동구매 등록`으로 두고 하단 탭은 유지한다(탭 루트이므로 뒤로 버튼은 두지 않는다). 기존 `/agents/new` 줄은 지운다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd frontend && npx vitest run src/AppShell`
Expected: PASS

- [ ] **Step 5: 커밋**

```bash
git add frontend/src/App.tsx frontend/src/AppShell
git commit -m "feat(agents): 자동구매 탭이 목록이 아니라 등록 폼으로 간다"
```

---

## Task 5: 목록을 구매 관리 탭으로 옮긴다

**Files:**
- Modify: `frontend/src/pages/my/PurchaseHistoryPage.tsx`
- Modify: `frontend/src/pages/ApiAgentListPage.tsx`
- Test: `frontend/src/pages/my/PurchaseHistoryPage.test.tsx`(없으면 생성), `frontend/src/pages/ApiAgentListPage.test.tsx`

구매 관리 탭이 넷이 된다 — `진행 중 · 지난 거래 · 자동구매 · 가격제안`. 스펙 §2.3이 정한 이름을 그대로 쓴다.

`ApiAgentListPage`는 화면이 아니라 **구매 관리 안에 박히는 조각**이 된다:
- 자기 백바·제목을 그리지 않는다(`useBackBarTitle` 호출과 `<h1>`을 지운다 — 구매 관리가 이미 제목을 갖는다)
- **우상단 `자동구매 등록` 버튼을 지운다** — 등록은 하단 탭이 맡는다
- 빈 상태의 `자동구매 등록하기` 링크는 **남긴다**(`/agents`로). 처음 온 사람에게는 그 안내가 필요하다
- 안쪽 탭(`진행 중 / 지난 자동구매`)은 그대로 두되 쿼리 이름이 겹치지 않게 `?sub=ended`로 바꾼다 — 바깥 구매 관리가 이미 `?tab=`을 쓴다

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```tsx
it('구매 관리에 자동구매 탭이 있다', async () => {
  render(<MemoryRouter initialEntries={['/my/purchases?tab=agents']}><PurchaseHistoryPage /></MemoryRouter>)
  expect(await screen.findByRole('button', { name: /자동구매/ })).toBeInTheDocument()
})
```

`ApiAgentListPage.test.tsx`에는 아래를 추가하고, 우상단 등록 버튼을 보던 기존 테스트는 **빈 상태 CTA를 보는 것으로 옮긴다**(지우지 않는다).

```tsx
it('구매 관리 안에서는 자기 제목과 등록 버튼을 그리지 않는다', async () => {
  vi.spyOn(tradeApi, 'automaticPurchases').mockResolvedValue({ items: [{ ...agent, status: 'ACTIVE' }], nextCursor: null, hasNext: false })
  vi.spyOn(catalogApi, 'performance').mockResolvedValue({ id: 214, title: '레미제라블 내한공연' } as never)
  render(<MemoryRouter><ApiAgentListPage /></MemoryRouter>)
  await screen.findByText('매칭 대기')
  expect(screen.queryByRole('link', { name: '자동구매 등록' })).not.toBeInTheDocument()
})

it('안쪽 탭은 sub 쿼리를 쓴다', async () => {
  vi.spyOn(tradeApi, 'automaticPurchases').mockResolvedValue({ items: [{ ...agent, status: 'EXPIRED' }], nextCursor: null, hasNext: false })
  vi.spyOn(catalogApi, 'performance').mockResolvedValue({ id: 214, title: '레미제라블 내한공연' } as never)
  render(<MemoryRouter initialEntries={['/my/purchases?tab=agents&sub=ended']}><ApiAgentListPage /></MemoryRouter>)
  expect(await screen.findByText('만료됨')).toBeInTheDocument()
})
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd frontend && npx vitest run src/pages/my src/pages/ApiAgentListPage.test.tsx`
Expected: FAIL

- [ ] **Step 3: 구현한다**

`PurchaseHistoryPage`의 `tabs`에 `['agents', '자동구매']`를 `past`와 `offers` 사이에 넣고, `useTab`이 그 값을 받아들이게 한다. `tab === 'agents'`면 `<ApiAgentListPage />`를 그린다 — `offers` 탭이 `<OffersPage />`를 그리는 것과 같은 방식이다.

`ApiAgentListPage`에서 백바 제목·`<h1>`·우상단 등록 링크를 지우고, 안쪽 탭 쿼리를 `sub`으로 바꾼다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd frontend && npx vitest run`
Expected: 전체 PASS

- [ ] **Step 5: 커밋**

```bash
git add frontend/src/pages
git commit -m "feat(agents): 자동구매 목록을 구매 관리 탭으로 옮긴다"
```

---

## Task 6: 알림 딥링크를 새 경로로

**Files:**
- Modify: `backend/src/main/java/com/getit/agent/AgentExpiryService.java`
- Modify: `backend/src/main/java/com/getit/payment/ApprovalCompensationService.java`
- Modify: `backend/src/main/java/com/getit/payment/PaymentFinalizer.java`
- Test: 위 셋을 덮는 기존 테스트 클래스(`AgentExpiryServiceTest`·`ApprovalCompensationServiceTest`·`PaymentFinalizerAgentPathTest`)

**이걸 빠뜨리면 알림이 등록 폼으로 떨어진다.** 어제 `/reverse/{id}`가 목업 전용 라우트라 404였던 것과 같은 종류의 실수다.

| 지금 | 바뀜 |
|---|---|
| `/agents?tab=ended` | `/my/purchases?tab=agents&sub=ended` |
| `/agents` (markReviewRequired) | `/my/purchases?tab=agents` |

- [ ] **Step 1: 기존 테스트의 기대값을 새 경로로 바꾼다**

세 테스트 클래스가 이미 경로를 단언하고 있다. 기대 문자열만 위 표대로 바꾼다.

- [ ] **Step 2: 실패를 확인한다**

Run: `cd backend && ./gradlew --no-daemon test --tests "*AgentExpiryServiceTest" --tests "*ApprovalCompensationServiceTest" --tests "*PaymentFinalizerAgentPathTest"`
Expected: FAIL — 옛 경로가 나온다

- [ ] **Step 3: 구현한다**

세 파일의 경로 문자열을 바꾼다. `PaymentFinalizer.agentPath(agentId, ended)`의 두 갈래는 그대로 유지하고 문자열만 교체한다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd backend && ./gradlew --no-daemon cleanTest test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 5: 커밋**

```bash
git add backend/src
git commit -m "fix(trade): 자동구매 알림이 구매 관리의 자동구매 탭을 가리키게 한다"
```

---

## Task 7: 문서와 실제 화면 확인

**Files:**
- Modify: `frontend/CLAUDE.md`

- [ ] **Step 1: `frontend/CLAUDE.md` 갱신**

"화면 위계와 진입점" 표의 자동구매 줄을 고치고, 앞 계획에서 넣은 "자동구매 화면은 탭 둘이다" 문단을 새 구조로 다시 쓴다.

- 하단 탭 `자동구매` → `/agents` **등록 폼**(판매 탭과 같은 성격)
- 목록 → `구매 관리`의 `자동구매` 탭. 안쪽 탭은 `?sub=ended`
- FAB `+ 자동구매` 제거. `/agents`의 FAB은 이제 AI 챗봇 하나뿐이다 — 기존 "FAB 줄이 둘이 된다" 문단을 지운다
- **자동구매 등록 폼은 네이티브 `select`·`datetime-local`을 쓰지 않는다.** 짧은 선택은 `ChoiceChips`, 목록이 긴 선택은 `PickerField`. 공용 컴포넌트 표에 둘을 넣는다

- [ ] **Step 2: 실제 화면 확인**

`cd frontend && npx vite` 후 로그인해 확인한다. 모바일 393px와 데스크톱 1280px 둘 다.

- 하단 `자동구매` 탭 → 등록 폼이 뜬다. 화면에 등록 버튼이 **하나도 중복되지 않는다**
- 좌석 형태·기다릴 시간이 칩이고 **고른 것이 표시된다**
- 자동결제 카드를 누르면 시트가 열린다. OS 드롭다운이 뜨지 않는다
- `구매 관리 > 자동구매` 탭에 목록이 있다
- 알림에서 온 링크(`/my/purchases?tab=agents&sub=ended`)가 지난 자동구매를 연다

- [ ] **Step 3: 전체 검증**

```bash
cd frontend && npx vitest run && npx tsc --noEmit && npm run lint
cd ../backend && ./gradlew --no-daemon cleanTest test
```

- [ ] **Step 4: 커밋**

```bash
git add frontend/CLAUDE.md
git commit -m "docs(frontend): 자동구매 탭이 등록 폼이 된 구조를 적는다"
```

---

## 범위 밖

- **남은 네이티브 `select` 7곳**(`TicketOcr` · `ListingEditor` · `MyListingsPage` · `SettlementAccountPanel` · 미리보기 화면 둘 · `admin-disputes`)은 이 계획에서 바꾸지 않는다. Task 1·2가 공용 부품을 만들어 두므로 각 화면을 건드릴 때 함께 바꾼다. 지금 한꺼번에 바꾸면 이 변경의 diff가 자동구매와 무관한 화면들로 번져 되돌리기 어려워진다.
- `ListingEditor`의 회차 직접 입력(`type="date"`·`type="time"`)도 같은 이유로 남긴다.
- 단계형 등록 폼(원 스펙 §4)은 계획 3으로 남는다. 이 계획은 폼의 **컨트롤**만 바꾸고 단계 구조는 건드리지 않는다.

---

## Task 8: 재생성은 원본당 한 번만 (요구사항·ERD·API)

**Files:**
- Modify: `docs/requirements/automatic-purchase-requirements.md`
- Modify: `docs/erd/getit-erd.md` (§3.8 `agent`)
- Modify: `docs/api/trade-api.md` (recreate 엔드포인트)

**왜 필요한가.** `같은 조건으로 다시 등록`을 여러 번 누르면 매번 새 에이전트가 생긴다. 프론트의 멱등키는 *응답을 못 받은 재시도*를 합치려는 장치라, 성공한 뒤 다시 누르면 새 키·새 만료시각으로 서버가 다른 요청으로 본다. 조건이 같은 `ACTIVE` 에이전트가 여럿이면 **각자 다른 매물을 잡아 카드가 여러 번 긁힌다.** 재등록 버튼 한 번에 그 위험이 열리는 것은 설계 의도가 아니다.

지금 백엔드는 막을 수단 자체가 없다 — `agent`에 원본을 가리키는 컬럼이 없어서 "이 원본에서 이미 재생성했다"를 알 수 없다. `sourceAgentId`는 응답에만 실리고 저장되지 않는다.

- [ ] **Step 1: 요구사항을 고친다**

`AP-REG-007` 본문에 규칙을 더한다(매니페스트 행은 그대로 — ID가 늘지 않는다).

```markdown
  - **원본 하나당 재생성은 한 번뿐이다.** 이미 재생성한 원본에 다시 요청하면 `409 AGENT_ALREADY_RECREATED`이며 아무것도 생성하지 않는다. 같은 조건을 한 건 더 걸고 싶으면 새로 등록한다 — 재생성 버튼을 두 번 눌러 조건이 같은 ACTIVE 에이전트가 둘이 되면 각자 다른 매물을 잡아 카드가 두 번 청구된다.
```

`AC-AP-REG-007` 행의 Then에 덧붙인다.

```
… 같은 원본에 재생성을 두 번째로 요청하면 409 AGENT_ALREADY_RECREATED이고 agent 행은 늘지 않는다
```

- [ ] **Step 2: ERD를 고친다**

`§3.8 agent` 표에 컬럼 한 줄을 넣는다. 위치는 `payment_method_id` 다음.

```markdown
| `source_agent_id` | `BIGINT` | NULL | FK → `agent.id` | `ux_agent_source (source_agent_id)` | 본인 | 재생성의 원본. 직접 등록한 에이전트는 NULL이다. **유니크라 원본 하나당 재생성이 한 번으로 강제된다**(`AP-REG-007`) |
```

유니크 인덱스가 규칙의 마지막 방어선이다 — 동시에 두 번 눌러도 DB가 막는다. `NULL`은 유니크 인덱스에서 서로 충돌하지 않으므로 직접 등록한 에이전트는 제한을 받지 않는다.

- [ ] **Step 3: API 명세를 고친다**

`POST /api/automatic-purchases/{agentId}/recreate`의 상태 선행조건에 한 줄, 오류 표에 한 행을 넣는다.

```markdown
- 원본이 이미 재생성된 적이 있으면 `409 AGENT_ALREADY_RECREATED`이며 아무것도 생성하지 않는다.
```

```markdown
| 409 | `AGENT_ALREADY_RECREATED` | 원본이 이미 재생성됨 |
```

`sourceAgentId` 필드 설명에 "재생성 응답에서만 채워지는" 대신 저장된 값임을 적는다.

- [ ] **Step 4: 문서 검증을 돌린다**

```bash
cd /Users/wolyong/workspace/S15P21B105-agent-ux
for f in docs/requirements/*.md; do
  awk -F'|' -v F="$f" '
    $2 ~ /^ [A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ | $/,"",id); m[id]++ }
    $2 ~ /^ AC-[A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ AC-| $/,"",id); a[id]++ }
    END { d=0; for(i in m) if(!(i in a)) d++; for(i in a) if(!(i in m)) d++;
          if (d>0) printf "%-50s mismatch=%d\n", F, d }' "$f"
done
grep -rnE 'TB[D]|TO[D]O|미정|추후 결정' docs/requirements docs/erd docs/api
```

Expected: 출력 없음(불일치 0, 금지어 0)

- [ ] **Step 5: 커밋**

```bash
git add docs/requirements docs/erd docs/api
git commit -m "docs(agents): 재생성을 원본당 한 번으로 못박는다"
```

---

## Task 9: 재생성 한 번 제한 — 마이그레이션과 백엔드

**Files:**
- Create: `backend/src/main/resources/db/migration/V63__add_agent_source_agent_id.sql`
- Modify: `backend/src/main/java/com/getit/agent/Agent.java`
- Modify: `backend/src/main/java/com/getit/agent/AgentRepository.java`
- Modify: `backend/src/main/java/com/getit/agent/AgentService.java`
- Modify: `backend/src/main/java/com/getit/agent/AgentErrors.java`
- Test: `backend/src/test/java/com/getit/agent/AgentApiTest.java`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`AgentApiTest`에 추가한다. 기존 재생성 테스트가 쓰는 픽스처 방식을 그대로 따른다.

```java
@Test
@DisplayName("같은 원본을 두 번 재생성하지 않는다")
void recreateOncePerSource() throws Exception {
    long source = insertAgent(AgentStatus.PAYMENT_FAILED);

    mockMvc.perform(recreate(source, "key-1")).andExpect(status().isCreated());
    mockMvc.perform(recreate(source, "key-2"))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("AGENT_ALREADY_RECREATED"));

    // 두 번째 요청이 행을 남기지 않았는지 — 원본 + 첫 재생성 = 2건
    assertThat(agentRepository.count()).isEqualTo(2);
}
```

`recreate(...)` 헬퍼가 없으면 기존 재생성 테스트가 요청을 만드는 방식을 그대로 뽑아 쓴다. 멱등키를 다르게 주는 것이 핵심이다 — 같은 키면 멱등 재생이라 이 규칙을 시험하지 못한다.

- [ ] **Step 2: 실패를 확인한다**

Run: `cd backend && ./gradlew --no-daemon test --tests "com.getit.agent.AgentApiTest"`
Expected: FAIL — 두 번째가 201로 통과하고 `count`가 3

- [ ] **Step 3: 구현한다**

마이그레이션:

```sql
-- 재생성의 원본. 유니크라 원본 하나당 재생성이 한 번으로 강제된다(AP-REG-007).
-- NULL은 유니크 인덱스에서 서로 충돌하지 않으므로 직접 등록한 에이전트는 제한을 받지 않는다.
ALTER TABLE `agent`
    ADD COLUMN `source_agent_id` BIGINT NULL AFTER `payment_method_id`,
    ADD CONSTRAINT `fk_agent_source` FOREIGN KEY (`source_agent_id`) REFERENCES `agent` (`id`),
    ADD UNIQUE KEY `ux_agent_source` (`source_agent_id`);
```

`Agent` 엔티티에 필드와 접근자를 더하고, 재생성 경로에서 원본 id를 채운다. 직접 등록(`Agent.register`)은 `null`로 둔다.

`AgentService`의 재생성에서 원본 상태를 확인하는 자리 **바로 옆에** 이미 재생성됐는지 확인한다 — 두 판정이 같은 곳에 있어야 나중에 한쪽만 고쳐지지 않는다.

```java
if (agentRepository.existsBySourceAgentId(sourceId)) {
    throw AgentErrors.agentAlreadyRecreated();
}
```

`AgentErrors`에 409를 더한다. 문구는 사용자가 할 일을 말한다 — "이미 다시 등록한 자동구매입니다. 같은 조건을 한 건 더 걸려면 새로 등록해 주세요."

유니크 인덱스가 최종 방어선이다. 동시에 두 번 들어오면 `DataIntegrityViolationException`이 나므로, 그것도 같은 409로 변환한다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd backend && ./gradlew --no-daemon cleanTest test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 5: 커밋**

```bash
git add backend/src
git commit -m "feat(agents): 재생성을 원본당 한 번으로 제한한다"
```

---

## Task 10: 프론트가 새 오류를 읽고, 이미 재생성한 건은 버튼을 내린다

**Files:**
- Modify: `frontend/src/features/agents/AgentEndedCard.tsx`
- Modify: `frontend/src/pages/ApiAgentListPage.tsx`
- Modify: `frontend/src/api/commerce.ts` (`AutomaticPurchase`에 `sourceAgentId`)
- Test: `frontend/src/features/agents/AgentEndedCard.test.tsx`, `frontend/src/pages/ApiAgentListPage.test.tsx`

서버가 막아 주더라도 **누를 수 없는 버튼을 보여주지 않는 것**이 먼저다. 409를 받고 나서야 알려 주면 막다른 길이 된다.

목록 응답의 각 항목이 자기 `sourceAgentId`를 실으므로, 화면은 "이 원본에서 재생성된 에이전트가 목록에 있는가"를 알 수 있다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```tsx
// AgentEndedCard.test.tsx
it('이미 다시 등록한 건은 등록 버튼 대신 안내를 보여준다', () => {
  wrap(<AgentEndedCard agent={{ ...agent, status: 'PAYMENT_FAILED', orderId: null }} title="인사이드 미"
        busy={false} recreated onRecreate={vi.fn()} />)
  expect(screen.queryByRole('button', { name: '같은 조건으로 다시 등록' })).not.toBeInTheDocument()
  expect(screen.getByText('이미 다시 등록했어요')).toBeInTheDocument()
})
```

```tsx
// ApiAgentListPage.test.tsx — 목록이 원본을 알아본다
it('재생성된 원본의 버튼을 내린다', async () => {
  vi.spyOn(tradeApi, 'automaticPurchases').mockResolvedValue({
    items: [
      { ...agent, id: 10, status: 'PAYMENT_FAILED', sourceAgentId: null },
      { ...agent, id: 11, status: 'ACTIVE', sourceAgentId: 10 },
    ], nextCursor: null, hasNext: false,
  })
  vi.spyOn(catalogApi, 'performance').mockResolvedValue({ id: 214, title: '레미제라블 내한공연' } as never)
  render(<MemoryRouter initialEntries={['/my/purchases?tab=agents&sub=ended']}><ApiAgentListPage /></MemoryRouter>)
  expect(await screen.findByText('이미 다시 등록했어요')).toBeInTheDocument()
})
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd frontend && npx vitest run src/features/agents/AgentEndedCard.test.tsx src/pages/ApiAgentListPage.test.tsx`
Expected: FAIL

- [ ] **Step 3: 구현한다**

`AutomaticPurchase` 타입에 `sourceAgentId: number | null`을 더한다.

`ApiAgentListPage`에서 `recreatedSources = new Set(items.map((i) => i.sourceAgentId).filter(Boolean))`를 만들고 `<AgentEndedCard recreated={recreatedSources.has(item.id)} …>`로 넘긴다.

`AgentEndedCard`의 액션 분기에 한 갈래를 더한다 — `recreated`면 버튼 대신 `이미 다시 등록했어요` 안내. 기존 세 갈래(DONE+주문 / DONE+주문없음 / 그 외 재등록)는 그대로 둔다.

`errorMessages`에 `AGENT_ALREADY_RECREATED`를 더한다 — 목록이 오래된 채로 눌렀을 때의 안전망이다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd frontend && npx vitest run && npx tsc --noEmit && npm run lint`
Expected: 전체 PASS

- [ ] **Step 5: 커밋**

```bash
git add frontend/src
git commit -m "feat(agents): 이미 다시 등록한 자동구매는 버튼 대신 안내를 보여준다"
```
