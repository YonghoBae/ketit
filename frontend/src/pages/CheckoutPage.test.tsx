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
    // 결제 화면에는 양도 방식 섹션이 없다 — 그건 상세 화면의 블록이다 (원본 payment 3944).
    expect(screen.getByRole('heading', { name: '결제 수단' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '양도 방식' })).not.toBeInTheDocument()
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

  // 원본 설계에서 채워진 1차 CTA는 `--ink`다. 초록은 배지·타임라인 점 같은 강조색이라
  // 여기서 초록으로 되돌아가면 원본과 어긋난다.
  it('paints the primary CTA with the ink treatment, not green', () => {
    renderAt('/checkout/jekyll')
    const cta = screen.getByRole('button', { name: '148,000원 안전결제 승인하기' })
    expect(cta.className).toContain('bg-ink')
    expect(cta.className).toContain('text-surface')
    expect(cta.className).not.toMatch(/bg-green/)
  })
})
