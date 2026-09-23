import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { StoreProvider } from '../../data/store'
import type { BuyerOrderItem } from '../../api'
import PurchaseHistoryPage, { ApiOrderCard } from './PurchaseHistoryPage'

const confirmedOrder = {
  id: 9107,
  status: 'CONFIRMED',
  totalAmount: 110000,
  quantity: 1,
  listing: {
    performanceTitle: '인사이드 미',
    sessionStartsAt: '2026-09-27T19:30:00+09:00',
    venueName: '테스트홀',
    seatGrade: 'R석',
  },
} as BuyerOrderItem

/**
 * 자동구매 목록은 이제 하단 탭(등록 폼이 된 `/agents`)이 아니라 구매 관리 안의 탭이다
 * — `ApiAgentListPage`를 `가격제안` 탭이 `OffersPage`를 얹는 것과 같은 방식으로 얹는다.
 */
describe('PurchaseHistoryPage', () => {
  it('구매 관리에 자동구매 탭이 있다', async () => {
    render(
      <StoreProvider>
        <MemoryRouter initialEntries={['/my/purchases?tab=agents']}>
          <PurchaseHistoryPage />
        </MemoryRouter>
      </StoreProvider>,
    )
    expect(await screen.findByRole('button', { name: /자동구매/ })).toBeInTheDocument()
  })

  it('구매확정 주문 카드에서 리뷰 작성으로 바로 이동한다', () => {
    render(<MemoryRouter><ApiOrderCard order={confirmedOrder} /></MemoryRouter>)
    expect(screen.getByRole('link', { name: '리뷰 작성' })).toHaveAttribute('href', '/trade/9107/review')
  })

  it('구매확정 전 주문에는 리뷰 작성 버튼을 노출하지 않는다', () => {
    render(<MemoryRouter><ApiOrderCard order={{ ...confirmedOrder, status: 'PAID' }} /></MemoryRouter>)
    expect(screen.queryByRole('link', { name: '리뷰 작성' })).not.toBeInTheDocument()
  })
})
