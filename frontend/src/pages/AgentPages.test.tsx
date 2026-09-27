import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from '../App'
import AgentListPage from './AgentListPage'
import { StoreProvider } from '../data/store'

/** 화면에 뒤로 버튼이 없는 탭 루트에서 히스토리를 한 칸 되감는다. */
function HistoryBack() {
  const navigate = useNavigate()
  return <button type="button" onClick={() => navigate(-1)}>히스토리 뒤로</button>
}

function renderAt(path: string) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StoreProvider>,
  )
}

function renderListPage() {
  return render(
    <StoreProvider>
      <MemoryRouter>
        <AgentListPage />
      </MemoryRouter>
    </StoreProvider>,
  )
}

/** 폼을 유효한 상태로 채운다 (검토 단계로 넘어갈 수 있는 최소 입력). */
async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('공연명'), '뮤지컬 데스노트')
  await user.clear(screen.getByLabelText('최대 희망 단가 (1매당 상한선)'))
  await user.type(screen.getByLabelText('최대 희망 단가 (1매당 상한선)'), '165000')
}

describe('AgentListPage', () => {
  it('lists the seeded conditions with their state and pay mode', async () => {
    renderListPage()
    expect(await screen.findAllByRole('link', { name: '진행 상태 보기' })).toHaveLength(2)
    expect(screen.getByText('VIP/R석 · 2매 연석 · 150,000원 이하')).toBeInTheDocument()
    expect(screen.getByText('자동 결제')).toBeInTheDocument()
    expect(screen.getByText('알림 전용')).toBeInTheDocument()
    expect(screen.getByText('매칭 대기')).toBeInTheDocument()
    // `일시정지`는 멈춘 카드의 배지와 감시 중 카드의 버튼 두 곳에 나온다.
    expect(screen.getAllByText(/일시정지/)).toHaveLength(2)
  })

  // 구매 관리 탭 안에 얹히는 조각이라 자기 제목·등록 버튼은 그리지 않는다 — 등록은
  // 하단 탭(`/agents`)의 몫이고, 구매 관리가 이미 제목을 그린다(ApiAgentListPage와 같은 이유).
  it('구매 관리 안에서는 자기 제목과 등록 버튼을 그리지 않는다', () => {
    renderListPage()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '조건 직접 입력' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '대화로 조건 설정' })).not.toBeInTheDocument()
  })

  it('shows the review product header with a poster and the venue', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    await user.type(screen.getByLabelText('공연명'), '뮤지컬 데스노트')
    await user.click(screen.getByRole('button', { name: '구매 조건 검토하기' }))
    expect(screen.getByText('충무아트센터 대극장 · 8/25, 8/27 회차')).toBeInTheDocument()
  })

  it('points 진행 상태 보기 at that agent, not at the /my dead end', () => {
    renderListPage()
    const progress = screen.getAllByRole('link', { name: '진행 상태 보기' })
    expect(progress).toHaveLength(2)
    expect(progress[0]).toHaveAttribute('href', '/agents/agent-1/match')
    expect(progress[1]).toHaveAttribute('href', '/agents/agent-2/match')
  })

  it('lets a 감시 중 자동구매 actually be paused from the card', async () => {
    const user = userEvent.setup()
    renderListPage()
    await user.click(
      screen.getByRole('button', { name: /^일시정지/ }),
    )
    // 멈춘 카드는 배지가 상태를 따르고, 멈출 버튼은 사라진다.
    expect(screen.queryByRole('button', { name: /일시정지/ })).not.toBeInTheDocument()
    expect(screen.getAllByText('일시정지')).toHaveLength(2)
  })
})

describe('AgentCreatePage', () => {
  it('rejects an empty performance title', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    await user.click(screen.getByRole('button', { name: '구매 조건 검토하기' }))
    expect(screen.getByText('공연명을 입력해주세요.')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 1, name: '자동구매 등록' }),
    ).toBeInTheDocument()
  })

  it('associates the price-cap hint with the input', () => {
    renderAt('/agents/new')
    const input = screen.getByLabelText('최대 희망 단가 (1매당 상한선)')
    const hintId = input.getAttribute('aria-describedby')!
    expect(document.getElementById(hintId)).toHaveTextContent(
      '정가 이하 금액만 등록할 수 있어요.',
    )
  })

  it('rejects a non-positive price cap', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    await user.type(screen.getByLabelText('공연명'), '뮤지컬 데스노트')
    await user.clear(screen.getByLabelText('최대 희망 단가 (1매당 상한선)'))
    await user.type(screen.getByLabelText('최대 희망 단가 (1매당 상한선)'), '0')
    await user.click(screen.getByRole('button', { name: '구매 조건 검토하기' }))
    expect(screen.getByText('상한가를 1원 이상으로 입력해주세요.')).toBeInTheDocument()
  })

  it('exposes every restored field as an accessible control', () => {
    renderAt('/agents/new')
    for (const group of [
      '희망 회차 (복수 선택 가능)',
      '구매 수량',
      '좌석 형태',
      '좌석 등급',
      '최소 판매자 리뷰 평점',
      '자동구매 만료 조건',
    ]) {
      expect(screen.getByRole('group', { name: group })).toBeInTheDocument()
    }
    // 활성 상태는 색이 아니라 aria-pressed 로도 노출된다. 기본값은 원본과 같은 2매.
    expect(screen.getByRole('button', { name: '2매' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '3매' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('toggles multiple 희망 회차 chips', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    // 기본값은 원본과 같은 8/25 · 8/27 두 회차다.
    const first = screen.getByRole('button', { name: '8/25(화) 19:30' })
    const second = screen.getByRole('button', { name: '8/27(목) 19:30' })
    const third = screen.getByRole('button', { name: '8/29(토) 19:30' })
    expect(first).toHaveAttribute('aria-pressed', 'true')
    expect(second).toHaveAttribute('aria-pressed', 'true')
    await user.click(third)
    expect(third).toHaveAttribute('aria-pressed', 'true')
    await user.click(second)
    expect(second).toHaveAttribute('aria-pressed', 'false')
    expect(first).toHaveAttribute('aria-pressed', 'true')
  })

  it('enables 연석 보증 only for 지정석 with 2매 이상', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    const adjacent = () => screen.getByRole('checkbox')
    // 기본값 2매 · 지정석이라 처음부터 켜져 있다.
    expect(adjacent()).toBeEnabled()
    expect(adjacent()).toBeChecked()
    await user.click(screen.getByRole('button', { name: '1매' }))
    expect(adjacent()).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '2매' }))
    expect(adjacent()).toBeEnabled()
    await user.click(screen.getByRole('button', { name: '스탠딩' }))
    expect(adjacent()).toBeDisabled()
    expect(adjacent()).not.toBeChecked()
  })

  it('does not register the agent on the first submit — only after the review confirm', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    await fillValidForm(user)
    await user.click(screen.getByRole('button', { name: '구매 조건 검토하기' }))

    // 검토 단계에 머무르고 목록은 아직 그대로다.
    expect(
      screen.getByRole('heading', { name: '이 조건으로 티켓 자동구매를 등록할까요?' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '진행 상태 보기' })).not.toBeInTheDocument()

    // 폼으로 돌아갔다가 확정하면 그때 딱 1건만 늘어난다 (첫 제출은 등록하지 않았다).
    await user.click(screen.getByRole('button', { name: '조건 변경' }))
    expect(screen.getByLabelText('공연명')).toHaveValue('뮤지컬 데스노트')
    await user.click(screen.getByRole('button', { name: '구매 조건 검토하기' }))
    await user.click(screen.getByRole('button', { name: '이 조건으로 자동구매 등록하기' }))
    expect(await screen.findAllByRole('link', { name: '진행 상태 보기' })).toHaveLength(3)
  })

  it('does not walk back into the finished form', async () => {
    const user = userEvent.setup()
    // `/my`에서 등록 화면으로 들어온 히스토리. 등록을 마치면 그 폼 항목이 `/agents`로
    // 대체돼야 하고, 한 칸 뒤로는 `/my`가 나와야 한다. push였다면 폼이 다시 나온다.
    // `/agents`는 탭 루트라 화면에 뒤로 버튼이 없어 히스토리를 직접 되감는다.
    render(
      <StoreProvider>
        <MemoryRouter initialEntries={['/my', '/agents/new']} initialIndex={1}>
          <HistoryBack />
          <App />
        </MemoryRouter>
      </StoreProvider>,
    )
    await fillValidForm(user)
    await user.click(screen.getByRole('button', { name: '구매 조건 검토하기' }))
    await user.click(screen.getByRole('button', { name: '이 조건으로 자동구매 등록하기' }))
    expect(await screen.findAllByRole('link', { name: '진행 상태 보기' })).toHaveLength(3)

    await user.click(screen.getByRole('button', { name: '히스토리 뒤로' }))
    expect(screen.queryByLabelText('공연명')).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 1, name: 'MY' })).toBeInTheDocument()
  })

  it('summarises the conditions and adds the agent on the final confirm', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    await fillValidForm(user)
    await user.click(screen.getByRole('button', { name: '구매 조건 검토하기' }))

    expect(screen.getByText('165,000원 이하')).toBeInTheDocument()
    expect(screen.getByText('2매 연석 보증 필수')).toBeInTheDocument()
    expect(screen.getByText('4.0점 이상')).toBeInTheDocument()
    // 티켓 상한가와 최대 결제 승인 한도 두 줄에 같은 금액이 선다 (원본 limit-card).
    expect(screen.getAllByText('330,000원')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: '이 조건으로 자동구매 등록하기' }))

    expect(await screen.findAllByRole('link', { name: '진행 상태 보기' })).toHaveLength(3)
    // 새 카드도 시드 카드와 같은 형식으로 선다.
    expect(screen.getByText('VIP/R석 · 2매 연석 · 165,000원 이하')).toBeInTheDocument()
  })

  it('shows the restored conditions on the review step and keeps them on the saved agent', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    await fillValidForm(user)
    // 기본값과 다른 조건을 골라서 실제로 실렸는지 구분한다.
    await user.click(screen.getByRole('button', { name: '4.5점 이상' }))
    await user.click(screen.getByRole('button', { name: '직접 종료할 때까지 유지' }))
    await user.click(screen.getByRole('button', { name: '구매 조건 검토하기' }))

    // 원본에서 이 조건들이 보이는 곳은 카드가 아니라 검토 화면이다.
    expect(screen.getByText('희망 회차').nextElementSibling).toHaveTextContent(
      '8/25(화) 19:30, 8/27(목) 19:30',
    )
    expect(screen.getByText('좌석 형태 · 등급').nextElementSibling).toHaveTextContent(
      '지정석 · VIP석 / R석',
    )
    expect(screen.getByText('최소 판매자 평점').nextElementSibling).toHaveTextContent(
      '4.5점 이상',
    )
    expect(screen.getByText('자동구매 만료').nextElementSibling).toHaveTextContent(
      '직접 종료할 때까지 유지',
    )

    await user.click(screen.getByRole('button', { name: '이 조건으로 자동구매 등록하기' }))
    const card = screen.getAllByRole('article')[0]
    expect(within(card).getByRole('heading', { name: '뮤지컬 데스노트' })).toBeInTheDocument()
    // 카드는 원본대로 3개 통계만 싣는다 — 복원한 조건은 저장만 된다 (store 테스트).
    expect(within(card).queryByText('4.5점 이상')).not.toBeInTheDocument()
  })

  it('shows the seeded 희망 회차 next to the seeded condition summary', () => {
    renderListPage()
    const card = screen.getAllByRole('article')[0]
    expect(within(card).getByText('8/25, 8/27')).toBeInTheDocument()
    expect(within(card).getByText('VIP/R석 · 2매 연석 · 150,000원 이하')).toBeInTheDocument()
  })
})
