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
    ['/agents', '티켓 맞춤 예약구매'],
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

  // 상태 어휘는 고정이고 화면에는 매핑된 한국어 레이블만 나온다.
  // `RESERVED`/`STANDING`은 좌석 형태 표기(`지정석 (RESERVED)`)라 상태 어휘가 아니다.
  const statusEnums = [
    'PAID', 'TICKET_SENT', 'CONFIRMED', 'DISPUTED', 'REFUND_PENDING', 'CANCELLED', 'REFUNDED',
    'PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'EXPIRED',
    'AVAILABLE', 'PAYMENT_PENDING', 'SUSPENDED_BY_POLICY', 'SOLD',
    'ACTIVE', 'PAUSED', 'DONE', 'PAYMENT_FAILED', 'PAYMENT_METHOD_INVALID',
    'REQUESTED', 'UNKNOWN', 'SUCCEEDED', 'FAILED', 'REVIEW_REQUIRED', 'REVOKED',
  ]

  it.each([
    '/', '/search', '/tickets/jekyll', '/checkout/jekyll', '/agents', '/agents/new',
    '/agents/new/chat', '/agents/agent-1/chat', '/agents/agent-1/match',
    '/chat', '/chat/thread-jekyll', '/trade/order-1', '/trade/order-1/dispute',
    '/sell', '/reverse/new', '/reverse/rev-1', '/reverse/target-1', '/reverse/listings/rev-1',
    '/my', '/my/profile', '/my/wishlist', '/my/recent', '/my/reviews', '/my/purchases',
    '/my/sales', '/my/addresses', '/my/payments', '/my/notifications', '/my/support', '/more',
  ])('never shows a raw status enum on %s', (path) => {
    const { container } = renderAt(path)
    const text = container.textContent ?? ''
    for (const token of statusEnums) {
      expect(text).not.toMatch(new RegExp(`\\b${token}\\b`))
    }
  })

  it('renders the global navigation', () => {
    renderAt('/')
    expect(screen.getAllByRole('link', { name: '예약구매' }).length).toBeGreaterThan(0)
  })
})
