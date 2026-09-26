import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { StoreProvider } from '../data/store'

function renderAt(path: string | { pathname: string; state: unknown }) {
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
    // 결제수단은 요약 박스 한 곳에만 나온다.
    expect(screen.getAllByText(/현대카드 •••• 4921/)).toHaveLength(1)
    expect(screen.getByText('1. 결제 완료')).toBeInTheDocument()
    expect(screen.getByText('4. 구매확정 → 판매자 정산')).toBeInTheDocument()
  })

  it('pays out 상품금액 + 배송비 to the seller on a 실물배송 order', async () => {
    const user = userEvent.setup()
    renderAt('/tickets/iu')
    await user.click(screen.getByRole('button', { name: '안전결제로 구매하기' }))
    await user.click(screen.getByRole('button', { name: '152,000원 안전결제 승인하기' }))
    // 금액은 히어로와 정산 표에만 나온다. 결제수단 줄에는 붙지 않는다.
    expect(screen.getByText(/현대카드 •••• 4921/)).not.toHaveTextContent('152,000원')
    expect(screen.getByText('배송비').nextElementSibling).toHaveTextContent('3,000원')
    expect(screen.getByText('판매자 정산 예정액').nextElementSibling).toHaveTextContent(
      '152,000원',
    )
  })

  // 한 결제에 금액이 둘 나오던 결함 — 히어로 · 결제 줄 · 양도 진행 1단계 · 정산 예정액이
  // 모두 같은 금액을 말한다.
  it('states one payment amount everywhere on the 지류 trade screen', async () => {
    const user = userEvent.setup()
    renderAt('/tickets/laughs')
    await user.click(screen.getByRole('button', { name: '안전결제로 구매하기' }))
    await user.click(screen.getByRole('button', { name: '181,000원 안전결제 승인하기' }))

    // 178,000 (티켓 금액) + 3,000 (배송비) = 181,000. 이 화면에 178,000은
    // `티켓 금액` 내역 한 줄에만 나온다.
    expect(screen.getAllByText('181,000원')).toHaveLength(2)
    expect(screen.getByText('티켓 금액').nextElementSibling).toHaveTextContent('178,000원')
    expect(screen.getByText('배송비').nextElementSibling).toHaveTextContent('3,000원')
    expect(screen.getByText('판매자 정산 예정액').nextElementSibling).toHaveTextContent(
      '181,000원',
    )
    expect(screen.getAllByText('178,000원')).toHaveLength(1)
  })

  // 체크아웃으로 만든 주문은 자동구매로 체결됐다고 말하지 않는다.
  it('does not claim a checkout order completed as a 자동구매', async () => {
    const user = userEvent.setup()
    renderAt('/tickets/laughs')
    await user.click(screen.getByRole('button', { name: '안전결제로 구매하기' }))
    await user.click(screen.getByRole('button', { name: '181,000원 안전결제 승인하기' }))
    expect(screen.getByText('구매 방식').nextElementSibling).toHaveTextContent(
      '직접 결제 (일반 구매)',
    )
    expect(screen.queryByText('조건부 자동구매 완료')).not.toBeInTheDocument()
  })

  it('shows the escrow hero and one order-status timeline', () => {
    renderAt('/trade/order-1')
    expect(screen.getByText('KETIT 에스크로 주문')).toBeInTheDocument()
    expect(screen.getByText('구매대금을 안전하게 보관 중이에요')).toBeInTheDocument()
    // 히어로 금액 = 판매자 정산 예정액 = 헤더 합계
    expect(screen.getByRole('heading', { name: '주문 상태 흐름' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '양도 진행' })).not.toBeInTheDocument()
    expect(screen.getByText('4. 구매확정 → 판매자 정산')).toBeInTheDocument()
  })

  it('keeps the dispute entry point while ticket delivery is pending', () => {
    renderAt('/trade/order-1')
    const dispute = screen.getByRole('link', { name: '문제 신고' })
    expect(dispute).toHaveAttribute('href', '/trade/order-1/dispute')
    expect(screen.queryByRole('button', { name: '구매확정하기' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '티켓 수령 확인' })).toBeInTheDocument()
  })

  it('redirects an unknown order id to the market home', () => {
    renderAt('/trade/nope')
    expect(screen.getByRole('heading', { level: 1, name: '마켓' })).toBeInTheDocument()
  })

  it('explains that purchase confirmation waits for ticket delivery', () => {
    renderAt('/trade/order-1')
    expect(screen.getByText('2. 티켓 전달').closest('li')).toHaveTextContent('대기')
  })

  it('판매자가 전달을 표시하지 않았으면 구매자가 수령을 기록하고, 그 자리에서 구매확정으로 잇는다', () => {
    renderAt('/trade/order-1')
    fireEvent.click(screen.getByRole('button', { name: '티켓 수령 확인' }))
    // 수령 기록은 구매확정이 아니다(ESCROW-STATE-010) — 버튼이 바뀌고 다음 할 일을 말한다.
    expect(screen.getByRole('status')).toHaveTextContent('아직 구매확정은 아니에요')
    expect(screen.getByRole('button', { name: '구매확정하기' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '티켓 수령 확인' })).not.toBeInTheDocument()
  })

  it('holds the escrow money while ticket delivery is pending', () => {
    renderAt('/trade/order-1')
    const hold = screen.getByText('3. KETIT 대금 보관 (에스크로)').closest('li')!
    expect(hold).toHaveTextContent('보관 중')
    expect(hold).not.toHaveTextContent('완료')
  })

  it('shows the auto-confirm footnote only while the order is open', () => {
    renderAt('/trade/order-1')
    expect(screen.getByText('현장 입장 확인을 위함이며')).toBeInTheDocument()
    expect(screen.getByText('공연 시작 24시간 후')).toBeInTheDocument()
  })

  it('결제 화면이 넘긴 완료 안내를 서버 주문 화면에서 토스트로 띄운다', async () => {
    // 결제 화면은 주문이 생기면 여기로 replace 이동한다. 완료 화면을 따로 두지 않는다.
    renderAt({ pathname: '/trade/33', state: { notice: '안전결제가 완료됐어요.' } })
    expect(await screen.findByText('안전결제가 완료됐어요.')).toBeInTheDocument()
  })

  it('결제 직후 첫 진입에만 이 기기로 알림 받기를 권한다', async () => {
    // 판매자와 채팅할 일이 곧 생긴다. 완료 안내(state.notice)가 있을 때만 권유 카드가 뜬다.
    renderAt({ pathname: '/trade/33', state: { notice: '안전결제가 완료됐어요.' } })
    expect(await screen.findByRole('region', { name: '이 기기로 알림 받기' })).toBeInTheDocument()
  })

  it('결제 직후가 아니면 주문 화면에서 알림을 권하지 않는다', async () => {
    renderAt('/trade/33')
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(screen.queryByRole('region', { name: '이 기기로 알림 받기' })).not.toBeInTheDocument()
  })
})
