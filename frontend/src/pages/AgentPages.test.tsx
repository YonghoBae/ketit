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
