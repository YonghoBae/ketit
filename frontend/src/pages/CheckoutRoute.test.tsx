import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CheckoutRoute from './CheckoutRoute'

// 테스트는 기본이 목업 모드다. 이 파일은 실제 API 모드의 진입 분기를 고정한다.
vi.mock('../config/runtime', () => ({ USE_MOCK_API: false, USE_REAL_API: true }))
vi.mock('../payments/tossWidget', () => ({
  mountTossWidget: vi.fn(async () => ({ requestPayment: async () => undefined, setAmount: async () => undefined, renderPaymentMethods: async () => undefined })),
}))
vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ token: 'test-token', user: { id: 9, email: 'buyer@example.com', nickname: '구매자', phoneNumber: '01012345678', pointBalance: 0 }, loading: false, refreshUser: async () => undefined }),
}))

const performance = { id: 214, title: '레미제라블 내한공연', genre: '뮤지컬', venueName: '블루스퀘어', posterUrl: null, startsOn: '2026-09-01', endsOn: '2026-09-30', seatScale: 1766, seatGradeParsed: true, seatGradePrices: { R: 132000 }, sessionCount: 1 }
const listing = {
  listingId: 5121, sellerId: 880, sellerNickname: '티켓요정', sellerReviewScore: 4.6,
  performanceId: 214, sessionId: 4487, sessionStartsAt: '2026-09-20T18:00:00+09:00',
  type: 'NORMAL', quantity: 2, seatType: 'RESERVED', seatGrade: 'R석', floor: 1, zone: 'F14',
  rowNo: '8', seatNumbers: [11, 12], entryNo: null, sellerAttestedAdjacent: true,
  delivery: ['PIN'], price: 100000, faceValue: 132000, currentUnitPrice: 100000,
  discountRate: 24, negotiable: true, offerAvailable: false, minOfferedPrice: null,
  remainingOfferCount: null, dutch: null, description: '', status: 'RESERVED',
  version: 1, createdAt: '2026-09-01T10:00:00+09:00', pricedAt: '2026-09-03T10:00:00+09:00',
}
const card = { id: 7, issuerCode: '41', cardType: '신용', maskedNumber: '100576******8098', alias: '신한 자동결제', status: 'ACTIVE', version: 0, revocation: 'NONE' }
const acceptedOffer = (overrides: Record<string, unknown> = {}) => ({
  priceOfferId: 2044, listingId: 5121, buyerId: 9, buyerNickname: '구매자', buyerReviewScore: null,
  offeredPrice: 88000, status: 'ACCEPTED', expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
  createdAt: '2026-09-25T10:00:00+09:00', updatedAt: '2026-09-25T10:01:00+09:00', ...overrides,
})

type Call = { url: string; init?: RequestInit }
function mockApi(offers: unknown[] = [acceptedOffer()], listingBody: Record<string, unknown> = listing) {
  const calls: Call[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input); calls.push({ url, init })
    if (url.endsWith('/api/payment-methods')) return new Response(JSON.stringify({ items: [card], nextCursor: null, hasNext: false }))
    if (url.includes('/api/price-offers?')) return new Response(JSON.stringify({ items: offers, nextCursor: null, hasNext: false }))
    if (url.includes('/purchase')) return new Response(JSON.stringify({ paymentId: 1, orderId: 33, orderStatus: 'PAID' }), { status: 201 })
    if (url.includes('/api/listings/')) return new Response(JSON.stringify(listingBody))
    if (url.includes('/api/performances/')) return new Response(JSON.stringify(performance))
    return new Response(null, { status: 404 })
  }))
  return calls
}

const renderRoute = (query: string) =>
  render(<MemoryRouter initialEntries={[`/checkout/5121${query}`]}><Routes><Route path="/checkout/:ticketId" element={<CheckoutRoute />} /><Route path="/trade/:orderId" element={<p>주문 화면</p>} /></Routes></MemoryRouter>)
const purchases = (calls: Call[]) => calls.filter(({ url, init }) => init?.method === 'POST' && url.includes('/purchase'))

beforeEach(() => vi.stubEnv('VITE_TOSS_CLIENT_KEY', 'test-client-key'))
afterEach(() => { sessionStorage.clear(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('CheckoutRoute 제안가 결제 (실제 API)', () => {
  it('수락된 제안은 서버의 제안가로 제안 전용 purchase에만 결제한다', async () => {
    const calls = mockApi()
    // URL에 금액을 끼워 넣어도 서버의 offeredPrice를 쓴다.
    renderRoute('?priceOfferId=2044&offerPrice=1000')
    expect(await screen.findByText('수락된 제안 #2044')).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: '176,000원 결제하기' }))

    await waitFor(() => expect(purchases(calls)).toHaveLength(1))
    const [purchase] = purchases(calls)
    expect(purchase.url).toMatch(/\/api\/price-offers\/2044\/purchase$/)
    expect(calls.some(({ url }) => /\/api\/listings\/\d+\/purchase/.test(url))).toBe(false)
    const body = JSON.parse(String(purchase.init?.body))
    expect(body).toMatchObject({ paymentMethodId: 7, amount: 176000, deliveryMethod: 'PIN', pointsUsed: 0 })
    expect(body.expectedUnitPrice).toBeUndefined()
    // 완료 안내는 주문 화면이 토스트로 띄운다(TradePage).
    expect(await screen.findByText('주문 화면')).toBeInTheDocument()
  })

  it.each([
    ['목록에 없는 제안', [] as unknown[], '?priceOfferId=2044'],
    ['수락되지 않은 제안', [acceptedOffer({ status: 'EXPIRED' })], '?priceOfferId=2044'],
    ['예약 시간이 지난 제안', [acceptedOffer({ expiresAt: new Date(Date.now() - 1000).toISOString() })], '?priceOfferId=2044'],
    ['숫자가 아닌 제안 번호', [acceptedOffer()], '?priceOfferId=abc'],
  ])('%s은 결제 버튼도 purchase 요청도 없다', async (_label, offers, query) => {
    const calls = mockApi(offers)
    renderRoute(query)
    expect(await screen.findByText(/이 제안으로는 결제할 수 없어요/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /결제하기/ })).not.toBeInTheDocument()
    expect(purchases(calls)).toHaveLength(0)
  })

  it('제안 쿼리가 없으면 공개가 purchase로 결제한다', async () => {
    // 공개가 구매는 AVAILABLE 매물만 받는다 — 예약(RESERVED)된 매물이면 결제 버튼 대신 안내가 나온다.
    const calls = mockApi([acceptedOffer()], { ...listing, status: 'AVAILABLE' })
    renderRoute('')
    await userEvent.click(await screen.findByRole('button', { name: '200,000원 결제하기' }))
    await waitFor(() => expect(purchases(calls)).toHaveLength(1))
    expect(purchases(calls)[0].url).toMatch(/\/api\/listings\/5121\/purchase$/)
    expect(calls.some(({ url }) => url.includes('/api/price-offers'))).toBe(false)
  })

  it('제안 쿼리 없이 예약된 매물에 들어오면 결제 버튼 대신 구매할 수 없다고 말한다', async () => {
    const calls = mockApi()
    renderRoute('')
    expect(await screen.findByText('현재 예약 중 상태라 구매할 수 없어요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /결제하기/ })).not.toBeInTheDocument()
    expect(purchases(calls)).toHaveLength(0)
  })
})
