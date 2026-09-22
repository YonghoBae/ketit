import { render, screen } from '@testing-library/react'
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

describe('AgentMatchPage', () => {
  it('shows the matched ticket and the five 조건 충족 rows', () => {
    renderAt('/agents/agent-1/match')
    expect(
      screen.getByRole('heading', { level: 1, name: '자동구매 매칭 완료' }),
    ).toBeInTheDocument()
    expect(screen.getByText('설정한 조건을 100% 충족하는 티켓이 매칭되었어요')).toBeInTheDocument()
    expect(screen.getByText('148,000원 / 매')).toBeInTheDocument()
    expect(screen.getByText('선택 회차').nextElementSibling).toHaveTextContent(
      '8/25(화) 19:30',
    )
    expect(screen.getByText('좌석 정보').nextElementSibling).toHaveTextContent(
      'R석 2층 3열 · 2매 연석 보증',
    )
    expect(screen.getByText('정가 대비').nextElementSibling).toHaveTextContent(
      '160,000원 → 148,000원 (7.5%↓)',
    )
    expect(screen.getByText('판매자 신뢰').nextElementSibling).toHaveTextContent(
      '휴대전화 인증 · ★ 4.8점 (14건 거래)',
    )
    expect(screen.getByText('양도 방식').nextElementSibling).toHaveTextContent(
      '모바일 공식 양도 (배송비 0원)',
    )
  })

  it('reports an AUTO_PAY match as already paid and links to the order', () => {
    renderAt('/agents/agent-1/match')
    expect(screen.getByText('자동 결제 승인 금액 (1매 기준)')).toBeInTheDocument()
    expect(screen.getByText('현대카드 •••• 4921로 결제 처리 중')).toBeInTheDocument()
    expect(screen.getByText(/현대카드 •••• 4921 정기결제 카드로 즉시 승인돼요/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '자동결제 완료 내역 보기' })).toHaveAttribute(
      'href',
      '/trade/order-1',
    )
  })

  it('never shows a NOTIFY_ONLY match as paid — it offers the checkout instead', () => {
    renderAt('/agents/agent-2/match')
    expect(screen.getByText('DAY6 2026 WORLD TOUR')).toBeInTheDocument()
    expect(screen.getByText('결제 예정 금액 (1매 기준)')).toBeInTheDocument()
    expect(screen.getByText('121,000원 / 매')).toBeInTheDocument()
    // 결제 완료를 주장하는 문구가 어디에도 없다.
    expect(screen.queryByText('자동 결제 승인 금액 (1매 기준)')).not.toBeInTheDocument()
    expect(screen.queryByText(/즉시 승인돼요/)).not.toBeInTheDocument()
    expect(screen.queryByText(/선착순 자동결제가 승인되었습니다/)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: '자동결제 완료 내역 보기' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '지금 결제하러 가기' })).toHaveAttribute(
      'href',
      '/checkout/day6',
    )
    expect(screen.getByText('알림전용이라 결제는 승인 후에 진행돼요.')).toBeInTheDocument()
  })

  it('redirects an agent with no match to the 자동구매 tab (now the registration form)', () => {
    renderAt('/agents/nope/match')
    expect(screen.getByRole('heading', { level: 1, name: '자동구매 등록' })).toBeInTheDocument()
  })
})
