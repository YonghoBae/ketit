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
    expect(screen.getByText('1. 결제 완료')).toBeInTheDocument()
    expect(screen.getByText('4. 구매확정 → 판매자 정산')).toBeInTheDocument()
  })

  it('pays out 상품금액 + 배송비 to the seller on a 실물배송 order', async () => {
    const user = userEvent.setup()
    renderAt('/tickets/iu')
    await user.click(screen.getByRole('button', { name: '안전결제로 구매하기' }))
    await user.click(screen.getByRole('button', { name: '152,000원 안전결제 승인하기' }))
    // 히어로 요약과 양도 진행 1단계가 같은 금액(상품금액 + 배송비)을 말한다.
    expect(screen.getAllByText(/현대카드 •••• 4921 · 152,000원/)).toHaveLength(2)
    expect(screen.getByText('배송비').nextElementSibling).toHaveTextContent('3,000원')
    expect(screen.getByText('판매자 정산 예정액').nextElementSibling).toHaveTextContent(
      '152,000원',
    )
  })

  // 결함 1 — 히어로 · 결제 줄 · 양도 진행 1단계 · 정산 예정액이 한 금액을 말해야 한다.
  it('states one payment amount everywhere on the 지류 trade screen', async () => {
    const user = userEvent.setup()
    renderAt('/tickets/laughs')
    await user.click(screen.getByRole('button', { name: '안전결제로 구매하기' }))
    await user.click(screen.getByRole('button', { name: '181,000원 안전결제 승인하기' }))

    // 178,000 (티켓 금액) + 3,000 (배송비) = 181,000. 이 화면에 178,000은
    // `티켓 금액` 내역 한 줄에만 나온다.
    expect(screen.getAllByText(/현대카드 •••• 4921 · 181,000원/)).toHaveLength(2)
    expect(screen.getByText('티켓 금액').nextElementSibling).toHaveTextContent('178,000원')
    expect(screen.getByText('배송비').nextElementSibling).toHaveTextContent('3,000원')
    expect(screen.getByText('판매자 정산 예정액').nextElementSibling).toHaveTextContent(
      '181,000원',
    )
    // 히어로 · 티켓 카드 결제 금액 행 · 정산 예정액 세 곳이 같은 금액을 말한다.
    expect(screen.getAllByText('181,000원')).toHaveLength(3)
    expect(screen.getAllByText('178,000원')).toHaveLength(1)
  })

  // 결함 2 — 체크아웃으로 만든 주문은 예약구매로 체결됐다고 말하지 않는다.
  it('does not claim a checkout order completed as a 예약구매', async () => {
    const user = userEvent.setup()
    renderAt('/tickets/laughs')
    await user.click(screen.getByRole('button', { name: '안전결제로 구매하기' }))
    await user.click(screen.getByRole('button', { name: '181,000원 안전결제 승인하기' }))
    expect(screen.getByText('구매 방식').nextElementSibling).toHaveTextContent(
      '직접 결제 (일반 구매)',
    )
    expect(screen.queryByText('조건부 예약구매 완료')).not.toBeInTheDocument()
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
    expect(dispute).toHaveAttribute('href', '/trade/order-1/dispute')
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
    // 확정 뒤에도 화면은 무엇이 끝났는지 말한다 (빈 자리로 남지 않는다).
    expect(screen.getByText('구매확정 완료')).toBeInTheDocument()
    expect(screen.getByText(/구매확정은 되돌릴 수 없어요/)).toBeInTheDocument()
    expect(screen.getByText('정산 완료')).toBeInTheDocument()
    expect(screen.getByText('보관 해제')).toBeInTheDocument()
    // CONFIRMED는 종결 — 상태를 바꾸는 컨트롤이 하나도 남지 않는다.
    expect(screen.queryByRole('button', { name: /확정|취소|신고|환불/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /신고/ })).not.toBeInTheDocument()
    expect(screen.queryByText('현장 입장 확인을 위함이며')).not.toBeInTheDocument()
  })

  it('never claims the ticket was transferred after confirming a PAID order', async () => {
    const user = userEvent.setup()
    renderAt('/trade/order-1')
    await user.click(screen.getByRole('button', { name: '구매확정하기' }))
    // ESCROW-STATE-001: 판매자 전달은 일어나지 않았다 — 완료로 주장하지 않는다.
    for (const title of ['양도 대기', '2. 티켓 전달']) {
      const row = screen.getByText(title).closest('li')!
      expect(row).toHaveTextContent('해당 없음')
      expect(row).not.toHaveTextContent('완료')
    }
    expect(screen.queryByText(/알려드릴게요/)).not.toBeInTheDocument()
    // 두 타임라인이 같은 이야기를 한다.
    expect(screen.getAllByText('해당 없음')).toHaveLength(2)
  })

  it('holds the escrow money while PAID and releases it on CONFIRMED', async () => {
    const user = userEvent.setup()
    renderAt('/trade/order-1')
    const hold = screen.getByText('3. GETIT 대금 보관 (에스크로)').closest('li')!
    expect(hold).toHaveTextContent('보관 중')
    // 아직 일어나지 않은 2단계 위에서 완료로 서지 않는다.
    expect(hold).not.toHaveTextContent('완료')
    await user.click(screen.getByRole('button', { name: '구매확정하기' }))
    expect(screen.getByText('3. GETIT 대금 보관 (에스크로)').closest('li')).toHaveTextContent(
      '보관 해제',
    )
  })

  it('shows the auto-confirm footnote only while the order is open', () => {
    renderAt('/trade/order-1')
    expect(screen.getByText('현장 입장 확인을 위함이며')).toBeInTheDocument()
    expect(screen.getByText('공연 시작 24시간 후')).toBeInTheDocument()
  })
})
