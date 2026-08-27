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

describe('CheckoutPage', () => {
  it('shows the ticket, the amount and the payment method before any order exists', () => {
    renderAt('/checkout/jekyll')
    expect(screen.getByRole('heading', { level: 1, name: '안전결제' })).toBeInTheDocument()
    expect(screen.getByText('뮤지컬 지킬앤하이드')).toBeInTheDocument()
    expect(screen.getByText('결제 금액').nextElementSibling).toHaveTextContent('148,000원')
    expect(screen.getByText('•••• •••• •••• 4921')).toBeInTheDocument()
    expect(screen.getByText('공식 양도')).toBeInTheDocument()
    // 아직 주문은 없다.
    expect(screen.queryByText('안전결제가 완료됐어요')).not.toBeInTheDocument()
  })

  it('agrees with PriceBreakdown on every money row', () => {
    renderAt('/checkout/laughs')
    expect(screen.getByText('정가 (KOPIS 연동)').nextElementSibling).toHaveTextContent(
      '190,000원',
    )
    expect(screen.getByText('배송비').nextElementSibling).toHaveTextContent(
      '3,000원 (지류 · 실물배송)',
    )
    expect(screen.getByText('플랫폼 중개 수수료').nextElementSibling).toHaveTextContent(
      '0원 (수수료 무료)',
    )
    expect(screen.getByText('결제 금액').nextElementSibling).toHaveTextContent('181,000원')
    expect(
      screen.getByRole('button', { name: '181,000원 안전결제 승인하기' }),
    ).toBeInTheDocument()
  })

  it('carries the 에스크로 and 정가 상한 copy', () => {
    renderAt('/checkout/jekyll')
    expect(screen.getByText('GETIT 안전결제 (에스크로 보호)')).toBeInTheDocument()
    expect(screen.getByText(/공연 시작 24시간 뒤에 정산됩니다/)).toBeInTheDocument()
    expect(screen.getByText(/정가보다/)).toHaveTextContent(
      '개정 공연법에 따라 결제 총액이 정가를 초과하는 거래는 원천 차단됩니다.',
    )
  })

  it('creates exactly one PAID order and lands on its trade page', async () => {
    const user = userEvent.setup()
    renderAt('/checkout/jekyll')
    await user.click(screen.getByRole('button', { name: '148,000원 안전결제 승인하기' }))
    expect(screen.getByRole('heading', { level: 1, name: '거래 진행' })).toBeInTheDocument()
    expect(screen.getByText('안전결제가 완료됐어요')).toBeInTheDocument()
    // fixture 주문(order-1)에 이어 order-2 하나만 생겼다.
    expect(screen.getByRole('link', { name: '문제 신고 (분쟁 접수)' })).toHaveAttribute(
      'href',
      '/trade/order-2/dispute',
    )
  })

  it('links 카드 변경 to the payment methods screen', () => {
    renderAt('/checkout/jekyll')
    expect(screen.getByRole('link', { name: '카드 변경' })).toHaveAttribute(
      'href',
      '/my/payments',
    )
  })

  it('redirects an unknown ticket id to the market home', () => {
    renderAt('/checkout/nope')
    expect(screen.getByRole('heading', { level: 1, name: '마켓' })).toBeInTheDocument()
  })
})
