import { render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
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

function Location() { const location = useLocation(); return <p>{location.pathname + location.search}</p> }
describe('PurchaseHistoryPage', () => {
  it('기존 자동구매 이전 기록 링크는 새 목록으로 이동한다', async () => {
    render(
      <StoreProvider>
        <MemoryRouter initialEntries={['/my/purchases?tab=agents&sub=ended']}>
          <PurchaseHistoryPage /><Location />
        </MemoryRouter>
      </StoreProvider>,
    )
    expect(await screen.findByText('/agents?sub=ended')).toBeInTheDocument()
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
