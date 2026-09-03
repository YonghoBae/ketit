import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ApiTicketDetailPage from './ApiTicketDetailPage'

const performance = {
  id: 214, title: '레미제라블 내한공연', genre: '뮤지컬', venueName: '블루스퀘어 신한카드홀',
  posterUrl: 'https://example.com/poster.jpg', startsOn: '2026-09-01', endsOn: '2026-09-30',
  seatScale: 1766, seatGradeParsed: true, seatGradePrices: { R: 132000 }, sessionCount: 1,
}

const listing = {
  listingId: 5121, sellerId: 880, sellerNickname: '티켓요정', sellerReviewScore: 4.6,
  performanceId: 214, sessionId: 4487, sessionStartsAt: '2026-09-20T18:00:00+09:00',
  type: 'NORMAL', quantity: 2, seatType: 'RESERVED', seatGrade: 'R석', floor: 1, zone: 'F14',
  rowNo: '8', seatNumbers: [11, 12], entryNo: null, sellerAttestedAdjacent: true,
  delivery: ['PIN', 'SHIPPING'], price: 120000, faceValue: 132000, currentUnitPrice: 120000,
  discountRate: 9, negotiable: true, offerAvailable: true, minOfferedPrice: 14000,
  remainingOfferCount: 2, dutch: null, description: '정식 예매 티켓입니다.', status: 'AVAILABLE',
  version: 0, createdAt: '2026-09-01T10:00:00+09:00', pricedAt: '2026-09-03T10:00:00+09:00',
}

function mockApi(overrides = {}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const payload = String(input).includes('/api/listings/') ? { ...listing, ...overrides } : performance
    return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
}

function renderPage() {
  return render(<MemoryRouter initialEntries={['/tickets/5121']}><Routes><Route path="/tickets/:ticketId" element={<ApiTicketDetailPage />} /></Routes></MemoryRouter>)
}

afterEach(() => vi.restoreAllMocks())

describe('ApiTicketDetailPage', () => {
  it('renders listing, seller, offer and purchase data from the API contract', async () => {
    mockApi()
    renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: performance.title })).toBeInTheDocument()
    expect(screen.getByText('R석 1층 F14 8열 11, 12번')).toBeInTheDocument()
    expect(screen.getByText('2매 · 연석 보증')).toBeInTheDocument()
    expect(screen.getByText('티켓요정')).toBeInTheDocument()
    expect(screen.getByText('★ 4.6')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '가격제안 · 2회 남음' })).toHaveAttribute('href', '/chat?listingId=5121')
    expect(screen.getByRole('link', { name: '240,000원 안전결제' })).toHaveAttribute('href', '/checkout/5121')
  })

  it('updates the total when shipping is selected', async () => {
    const user = userEvent.setup()
    mockApi()
    renderPage()
    await screen.findByText('티켓요정')
    await user.click(screen.getByRole('button', { name: /실물 배송/ }))
    expect(screen.getByText('배송비').nextElementSibling).toHaveTextContent('3,000원')
    expect(screen.getByRole('link', { name: '243,000원 안전결제' })).toBeInTheDocument()
  })

  it('does not expose purchase or offer actions for a sold listing', async () => {
    mockApi({ status: 'SOLD', offerAvailable: false, remainingOfferCount: null })
    renderPage()
    expect(await screen.findByText('현재 판매 완료 상태라 구매할 수 없어요.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /안전결제/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /가격제안/ })).not.toBeInTheDocument()
  })
})
