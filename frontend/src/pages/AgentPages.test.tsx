import { render, screen, within } from '@testing-library/react'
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

/** 폼을 유효한 상태로 채운다 (검토 단계로 넘어갈 수 있는 최소 입력). */
async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  // 공연명은 fixture 값으로 프리필돼 있다 — 다른 공연을 쓰려면 먼저 비운다.
  await user.clear(screen.getByLabelText('공연명 (KOPIS 연동)'))
  await user.type(screen.getByLabelText('공연명 (KOPIS 연동)'), '뮤지컬 데스노트')
  await user.clear(screen.getByLabelText('최대 희망 단가 (1매당 상한선)'))
  await user.type(screen.getByLabelText('최대 희망 단가 (1매당 상한선)'), '165000')
}

describe('AgentListPage', () => {
  it('lists the seeded conditions with their state and pay mode', () => {
    renderAt('/agents')
    expect(screen.getByText('진행 중인 예약구매 (2건)')).toBeInTheDocument()
    expect(
      screen.getByText('8/25, 8/27 · VIP/R석 · 2매 연석 · 150,000원 이하'),
    ).toBeInTheDocument()
    // 통계 칸은 감시 중인 카드(DAY6)에만 있다 — 지킬앤하이드는 이미 결제가 끝나 멈춰 있다.
    expect(screen.getByText('알림 전용')).toBeInTheDocument()
    expect(screen.getByText('매칭 대기')).toBeInTheDocument()
    expect(screen.getByText('일시정지')).toBeInTheDocument()
  })

  // 일시정지 카드는 통계 칸 없이 `조건 수정` 하나만 갖는다.
  it('gives the paused card no stats row and no second action', () => {
    renderAt('/agents')
    const paused = screen.getAllByRole('article')[0]
    expect(within(paused).getByText('일시정지')).toBeInTheDocument()
    expect(within(paused).queryByText('구매 방식')).not.toBeInTheDocument()
    expect(within(paused).queryByText('자동 결제')).not.toBeInTheDocument()
    expect(within(paused).queryByRole('button', { name: '진행 상태 보기' })).not.toBeInTheDocument()
  })

  // 원본 agent-active의 `일시정지`는 상태 pill이 아니라 행동 버튼이다.
  it('pauses a running 예약구매 from the status card and shows the card follow the state', async () => {
    const user = userEvent.setup()
    renderAt('/agents')
    await user.click(screen.getByRole('button', { name: '진행 상태 보기' }))
    await user.click(screen.getByRole('button', { name: '일시정지' }))

    const card = screen.getAllByRole('article')[1]
    expect(within(card).getByText('일시정지')).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: '진행 상태 보기' })).not.toBeInTheDocument()
    // 멈춘 예약구매 위에 `가동 중` 패널이 남아 있으면 화면이 거짓말을 한다.
    expect(screen.queryByText('가동 중 · 조건 매칭 대기 중')).not.toBeInTheDocument()
  })

  it('heads the screen with the original body headline and no intro paragraph', () => {
    renderAt('/agents')
    const h1 = screen.getByRole('heading', { level: 1, name: '티켓 맞춤 예약구매' })
    expect(h1).toBeInTheDocument()
    // 원본은 h1 바로 다음이 진입 타일이다 — 사이에 문단이 없다.
    expect(h1.nextElementSibling).toContainElement(
      screen.getByRole('link', { name: '대화로 조건 설정' }),
    )
  })

  it('shows the review product header with a poster and the venue', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    await user.clear(screen.getByLabelText('공연명 (KOPIS 연동)'))
    await user.type(screen.getByLabelText('공연명 (KOPIS 연동)'), '뮤지컬 데스노트')
    await user.click(screen.getByRole('button', { name: '구매 조건 검토하기' }))
    expect(screen.getByText('충무아트센터 대극장 · 8/25, 8/27 회차')).toBeInTheDocument()
  })

  it('offers both entry CTAs, the conversational one pointing at the 예약구매 대화', () => {
    renderAt('/agents')
    expect(screen.getByRole('link', { name: '조건 직접 입력' })).toHaveAttribute(
      'href',
      '/agents/new',
    )
    expect(screen.getByRole('link', { name: '대화로 조건 설정' })).toHaveAttribute(
      'href',
      '/agents/new/chat',
    )
  })

  it('links 조건 수정 from every card', () => {
    renderAt('/agents')
    const edit = screen.getAllByRole('link', { name: '조건 수정' })
    expect(edit).toHaveLength(2)
    expect(edit[0]).toHaveAttribute('href', '/agents/new')
  })

  // 원본 agent-active. 라우트를 늘릴 수 없어 카드 자리에서 펼친다.
  it('expands the 진행 상태 panel in place with the detection activity and a match CTA', async () => {
    const user = userEvent.setup()
    renderAt('/agents')
    const toggle = screen.getByRole('button', { name: '진행 상태 보기' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('최근 실시간 탐지 활동')).not.toBeInTheDocument()

    await user.click(toggle)
    // 펼치면 요약 카드가 진행 상태로 **교체**된다 — 같은 조건이 두 번 나오지 않는다.
    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(screen.getAllByText('DAY6 2026 WORLD TOUR')).toHaveLength(1)
    expect(screen.getByRole('button', { name: '진행 상태 닫기' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(screen.getByText('가동 중 · 조건 매칭 대기 중')).toBeInTheDocument()
    expect(screen.getByText('최근 실시간 탐지 활동')).toBeInTheDocument()
    expect(screen.getByText('모든 조건 충족 티켓 발견!')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '조건 충족 매칭 결과 확인' })).toHaveAttribute(
      'href',
      '/agents/agent-2/match',
    )

    await user.click(screen.getByRole('button', { name: '진행 상태 닫기' }))
    expect(screen.queryByText('최근 실시간 탐지 활동')).not.toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(2)
  })
})

describe('AgentCreatePage', () => {
  it('rejects an empty performance title', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    await user.clear(screen.getByLabelText('공연명 (KOPIS 연동)'))
    await user.click(screen.getByRole('button', { name: '구매 조건 검토하기' }))
    expect(screen.getByText('공연명을 입력해주세요.')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 1, name: '예약구매 조건 설정' }),
    ).toBeInTheDocument()
  })

  // 결함 4 — 원본처럼 공연명이 채워진 채로 열려야 콜드 로드에서 검토 단계로 갈 수 있다.
  it('advances to the review step on a cold load without typing anything', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    expect(screen.getByLabelText('공연명 (KOPIS 연동)')).toHaveValue('뮤지컬 지킬앤하이드')
    await user.click(screen.getByRole('button', { name: '구매 조건 검토하기' }))
    expect(
      screen.getByRole('heading', { name: '이 조건으로 티켓 예약구매를 등록할까요?' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('공연명을 입력해주세요.')).not.toBeInTheDocument()
  })

  // 결함 7 — 단가도 앱의 나머지 금액과 같은 콤마 표기다.
  it('renders the price cap comma-formatted and keeps it typable', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    const input = screen.getByLabelText('최대 희망 단가 (1매당 상한선)')
    expect(input).toHaveValue('150,000')
    await user.clear(input)
    await user.type(input, '165000')
    expect(input).toHaveValue('165,000')
    await user.click(screen.getByRole('button', { name: '구매 조건 검토하기' }))
    expect(screen.getByText('165,000원 이하')).toBeInTheDocument()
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
      '좌석 형태 및 등급',
      '최소 판매자 신뢰점수 (trust_score)',
    ]) {
      expect(screen.getByRole('group', { name: group })).toBeInTheDocument()
    }
    // 원본 만료 조건은 선택지가 아니라 읽기 전용 한 줄이다.
    const expiryField = screen.getByLabelText('예약구매 만료 조건')
    expect(expiryField).toHaveValue('회차 시작 3시간 전 자동 종료')
    expect(expiryField).toHaveAttribute('readonly')
    // 활성 상태는 색이 아니라 aria-pressed 로도 노출된다. 기본값은 원본과 같은 2매.
    expect(screen.getByRole('button', { name: '2매' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '3매' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('toggles multiple 희망 회차 chips', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    // 기본값은 원본과 같은 8/25 · 8/27 두 회차다.
    const first = screen.getByRole('button', { name: '8/25(월) 19:30' })
    const second = screen.getByRole('button', { name: '8/27(수) 19:30' })
    const third = screen.getByRole('button', { name: '8/29(금) 19:30' })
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
      screen.getByRole('heading', { name: '이 조건으로 티켓 예약구매를 등록할까요?' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('진행 중인 예약구매 (3건)')).not.toBeInTheDocument()

    // 폼으로 돌아갔다가 확정하면 그때 딱 1건만 늘어난다 (첫 제출은 등록하지 않았다).
    await user.click(screen.getByRole('button', { name: '조건 변경' }))
    expect(screen.getByLabelText('공연명 (KOPIS 연동)')).toHaveValue('뮤지컬 데스노트')
    await user.click(screen.getByRole('button', { name: '구매 조건 검토하기' }))
    await user.click(screen.getByRole('button', { name: '이 조건으로 예약구매 등록하기' }))
    expect(screen.getByText('진행 중인 예약구매 (3건)')).toBeInTheDocument()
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

    await user.click(screen.getByRole('button', { name: '이 조건으로 예약구매 등록하기' }))

    expect(
      screen.getByRole('heading', { level: 1, name: '티켓 맞춤 예약구매' }),
    ).toBeInTheDocument()
    expect(screen.getByText('진행 중인 예약구매 (3건)')).toBeInTheDocument()
    // 새 카드도 시드 카드와 같은 형식으로 선다.
    expect(
      screen.getByText(/VIP\/R석 · 2매 연석 · 165,000원 이하/),
    ).toBeInTheDocument()
  })

  it('shows the restored conditions on the review step and keeps them on the saved agent', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new')
    await fillValidForm(user)
    // 기본값과 다른 조건을 골라서 실제로 실렸는지 구분한다.
    await user.click(screen.getByRole('button', { name: '4.5점 이상' }))
    await user.click(screen.getByRole('button', { name: '구매 조건 검토하기' }))

    // 회차는 제품 헤더 부제에만 있고 조건 행으로 중복되지 않는다 (원본 5행).
    expect(screen.getByText(/8\/25, 8\/27 회차/)).toBeInTheDocument()
    expect(screen.queryByText('희망 회차')).not.toBeInTheDocument()
    // 원본에서 이 조건들이 보이는 곳은 카드가 아니라 검토 화면이다.
    // 매물 어휘(RESERVED)는 화면에 나오지 않는다 — 레이블만 매핑된다.
    expect(screen.getByText('좌석 유형 · 등급').nextElementSibling).toHaveTextContent(
      '지정석 · VIP석 / R석',
    )
    expect(screen.getByText('최소 판매자 평점').nextElementSibling).toHaveTextContent(
      '4.5점 이상',
    )
    expect(screen.getByText('예약구매 만료').nextElementSibling).toHaveTextContent(
      '회차 시작 3시간 전 자동 종료',
    )

    await user.click(screen.getByRole('button', { name: '이 조건으로 예약구매 등록하기' }))
    const card = screen.getAllByRole('article')[0]
    expect(within(card).getByRole('heading', { name: '뮤지컬 데스노트' })).toBeInTheDocument()
    // 카드는 원본대로 3개 통계만 싣는다 — 복원한 조건은 저장만 된다 (store 테스트).
    expect(within(card).queryByText('4.5점 이상')).not.toBeInTheDocument()
  })

  it('shows the seeded 희망 회차 next to the seeded condition summary', () => {
    renderAt('/agents')
    const card = screen.getAllByRole('article')[0]
    expect(
      within(card).getByText('8/25, 8/27 · VIP/R석 · 2매 연석 · 150,000원 이하'),
    ).toBeInTheDocument()
  })
})
