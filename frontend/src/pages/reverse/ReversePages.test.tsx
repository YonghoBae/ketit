import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from '../../App'
import { StoreProvider } from '../../data/store'

function renderAt(path: string) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StoreProvider>,
  )
}

describe('ReverseDetailPage', () => {
  it('shows the stored dutch prices without simulating a tick', () => {
    renderAt('/reverse/listings/rv-laughs')
    expect(
      screen.getByRole('heading', { level: 1, name: '역경매 티켓' }),
    ).toBeInTheDocument()
    expect(screen.getByText('178,000원')).toBeInTheDocument()
    expect(screen.getByText('174,000원')).toBeInTheDocument()
    expect(screen.getByText('00:42:16')).toBeInTheDocument()
    expect(screen.getByText('시작가 190,000원 (정가)')).toBeInTheDocument()
    expect(screen.getByText('정가에서 12,000원 내려왔어요.')).toBeInTheDocument()
  })

  it('links to the target-price setup and the checkout of the same ticket', () => {
    renderAt('/reverse/listings/rv-laughs')
    expect(screen.getByRole('link', { name: '목표가 자동구매' })).toHaveAttribute(
      'href',
      '/reverse/new?listing=rv-laughs',
    )
    expect(screen.getByRole('link', { name: '지금 178,000원에 구매' })).toHaveAttribute(
      'href',
      '/checkout/laughs',
    )
  })

  it('keeps its heading for an unknown listing', () => {
    renderAt('/reverse/listings/rev-1')
    expect(screen.getByRole('heading', { level: 1, name: '역경매 티켓' })).toBeInTheDocument()
    expect(screen.getByText(/역경매를 찾을 수 없어요/)).toBeInTheDocument()
  })
})

describe('ReverseSetupPage', () => {
  it('prices the reservation with the platform shipping fee, not the original 0원', async () => {
    const user = userEvent.setup()
    renderAt('/reverse/new?listing=rv-laughs')
    expect(screen.getByRole('heading', { level: 1, name: '자동구매 설정' })).toBeInTheDocument()
    // 목표가는 24px 대표 금액으로 보이고, `금액 변경`을 눌러야 입력 필드가 열린다.
    expect(screen.getAllByText('158,000원').length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: '금액 변경' }))
    expect(screen.getByLabelText('목표 구매가')).toHaveValue('158,000')
    expect(screen.getByText('3,000원 (지류 · 실물배송)')).toBeInTheDocument()
    expect(screen.getByText('161,000원')).toBeInTheDocument()
  })

  it('rejects a target above the current price and creates nothing', async () => {
    const user = userEvent.setup()
    renderAt('/reverse/new?listing=rv-laughs')
    await user.click(screen.getByRole('button', { name: '금액 변경' }))
    const target = screen.getByLabelText('목표 구매가')
    await user.clear(target)
    await user.type(target, '180000')
    await user.click(screen.getByRole('button', { name: /목표가 예약구매 걸기/ }))
    expect(screen.getByRole('alert')).toHaveTextContent(
      '목표가는 현재가 178,000원 이하로 입력해주세요.',
    )
    expect(screen.getByRole('heading', { level: 1, name: '자동구매 설정' })).toBeInTheDocument()
  })

  it('creates a reservation and lands on its watch screen', async () => {
    const user = userEvent.setup()
    renderAt('/reverse/new?listing=rv-laughs')
    await user.click(screen.getByRole('button', { name: '금액 변경' }))
    const target = screen.getByLabelText('목표 구매가')
    await user.clear(target)
    await user.type(target, '150000')
    await user.click(screen.getByRole('button', { name: '150,000원에 목표가 예약구매 걸기' }))
    expect(
      screen.getByRole('heading', { level: 1, name: '역경매 목표가 예약' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('150,000원 이하').length).toBe(2)
    // 총액은 store가 계산한다: 150,000 + 3,000 배송비 + 0 수수료.
    expect(screen.getByText('153,000원')).toBeInTheDocument()
  })
})

describe('ReverseAgentPage', () => {
  it('shows the seeded reservation and its watched price', () => {
    renderAt('/reverse/target-1')
    expect(screen.getByText('목표가 매칭 대기 중')).toBeInTheDocument()
    expect(screen.getAllByText('178,000원').length).toBe(2)
    expect(screen.getAllByText('158,000원 이하').length).toBe(2)
    expect(screen.getByText('161,000원')).toBeInTheDocument()
    expect(screen.getByText('목표 가격 158,000원 이하 대기 중')).toBeInTheDocument()
  })

  it('cancels the reservation and stops offering the cancel action', async () => {
    const user = userEvent.setup()
    renderAt('/reverse/target-1')
    await user.click(screen.getByRole('button', { name: '목표가 예약구매 해제' }))
    expect(screen.getByText('예약구매 해제됨')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: '목표가 예약구매 해제' }),
    ).not.toBeInTheDocument()
  })

  it('keeps its heading for an unknown reservation', () => {
    renderAt('/reverse/rev-1')
    expect(
      screen.getByRole('heading', { level: 1, name: '역경매 목표가 예약' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/목표가 예약을 찾을 수 없어요/)).toBeInTheDocument()
  })
})
