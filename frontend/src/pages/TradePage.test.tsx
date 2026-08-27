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
    // 결제수단·금액은 요약 박스와 양도 진행 1단계(fixture) 두 곳에 나온다.
    expect(screen.getAllByText(/현대카드 •••• 4921/)).toHaveLength(2)
    expect(screen.getByText('1. 결제 완료 (PAID)')).toBeInTheDocument()
    expect(screen.getByText('4. 구매확정 → 판매자 정산 (CONFIRMED)')).toBeInTheDocument()
  })

  it('pays out 상품금액 + 배송비 to the seller on a 실물배송 order', async () => {
    const user = userEvent.setup()
    renderAt('/tickets/iu')
    await user.click(screen.getByRole('button', { name: '안전결제로 구매하기' }))
    expect(screen.getByText(/현대카드 •••• 4921 · 152,000원/)).toBeInTheDocument()
    expect(screen.getByText('배송비').nextElementSibling).toHaveTextContent('3,000원')
    expect(screen.getByText('판매자 정산 예정액').nextElementSibling).toHaveTextContent(
      '152,000원',
    )
  })

  it('shows the escrow hero and the 양도 진행 timeline alongside the order-status one', () => {
    renderAt('/trade/order-1')
    expect(screen.getByText('GETIT 에스크로 주문')).toBeInTheDocument()
    expect(screen.getByText('구매대금을 안전하게 보관 중이에요')).toBeInTheDocument()
    // 히어로 금액 = 판매자 정산 예정액 = 헤더 합계
    expect(screen.getByRole('heading', { name: '양도 진행' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '주문 상태 흐름' })).toBeInTheDocument()
    expect(screen.getByText('안전결제 완료')).toBeInTheDocument()
    expect(screen.getByText('판매자에게 양도 요청 전달')).toBeInTheDocument()
    expect(screen.getByText('양도 대기')).toBeInTheDocument()
    expect(screen.getByText('양도 확인 · 구매확정')).toBeInTheDocument()
  })

  it('hides the dispute entry point once the order is confirmed', async () => {
    const user = userEvent.setup()
    renderAt('/trade/order-1')
    const dispute = screen.getByRole('link', { name: '문제 신고 (분쟁 접수)' })
    expect(dispute).toHaveAttribute('href', '/my')
    await user.click(screen.getByRole('button', { name: '구매확정하기' }))
    expect(
      screen.queryByRole('link', { name: '문제 신고 (분쟁 접수)' }),
    ).not.toBeInTheDocument()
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
    expect(screen.getAllByText('완료')).toHaveLength(4)
    expect(screen.queryByText('대기')).not.toBeInTheDocument()
    expect(screen.queryByText(/공연 시작 24시간 후 자동으로/)).not.toBeInTheDocument()
  })

  it('shows the auto-confirm footnote only while the order is open', () => {
    renderAt('/trade/order-1')
    expect(screen.getByText(/공연 시작 24시간 후 자동으로/)).toBeInTheDocument()
  })
})
