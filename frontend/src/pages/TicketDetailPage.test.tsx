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

describe('TicketDetailPage', () => {
  it('shows performance, seat and casting information', () => {
    renderAt('/tickets/jekyll')
    expect(screen.getByText('뮤지컬 지킬앤하이드')).toBeInTheDocument()
    expect(screen.getByText('샤롯데씨어터')).toBeInTheDocument()
    expect(screen.getByText('R석 2층 3열 · 2매 연석')).toBeInTheDocument()
    expect(
      screen.getByText('지킬/하이드 홍광호 · 루시 선민 · 엠마 윤공주'),
    ).toBeInTheDocument()
  })

  it('breaks down the price with a zero platform fee', () => {
    renderAt('/tickets/jekyll')
    expect(screen.getByText('정가 (KOPIS 연동)')).toBeInTheDocument()
    expect(screen.getByText('티켓 금액')).toBeInTheDocument()
    expect(screen.queryByText('판매단가')).not.toBeInTheDocument()
    expect(screen.getByText('160,000원')).toBeInTheDocument()
    expect(screen.getByText('148,000원')).toBeInTheDocument()
    expect(screen.getByText('0원 (수수료 무료)')).toBeInTheDocument()
    expect(screen.getByText('0원 (모바일 · 공식양도)')).toBeInTheDocument()
  })

  it('charges 3,000원 배송비 on a 실물배송 ticket and adds it to the total', () => {
    renderAt('/tickets/laughs')
    expect(screen.getByText('3,000원 (지류 · 실물배송)')).toBeInTheDocument()
    expect(screen.getByText('결제 금액').nextElementSibling).toHaveTextContent('181,000원')
  })

  it('redirects an unknown ticket id to the market home', () => {
    renderAt('/tickets/nope')
    expect(screen.getByRole('heading', { level: 1, name: '마켓' })).toBeInTheDocument()
  })

  it('creates a PAID order and moves to the trade route', async () => {
    const user = userEvent.setup()
    renderAt('/tickets/day6')
    await user.click(screen.getByRole('button', { name: '안전결제로 구매하기' }))
    expect(screen.getByRole('heading', { level: 1, name: '거래 진행' })).toBeInTheDocument()
    expect(screen.getByText('안전결제가 완료됐어요')).toBeInTheDocument()
    expect(screen.getByText('DAY6 2026 WORLD TOUR')).toBeInTheDocument()
  })
})
