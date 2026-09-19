import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ApiAgentCreatePage from './ApiAgentCreatePage'
import ApiAgentListPage from './ApiAgentListPage'

const performance = { id: 101, title: '뮤지컬 데스노트', genre: '뮤지컬', venueName: '충무아트센터', posterUrl: null, startsOn: '2026-09-10', endsOn: '2026-09-20', seatScale: 1000, seatGradeParsed: true, seatGradePrices: { VIP: 150000 }, sessionCount: 2 }
const method = { id: 7, issuerCode: '41', cardType: '신용', maskedNumber: '100576******8098', alias: '신한 자동결제', status: 'ACTIVE', version: 0, revocation: 'NONE' }
const agent = { id: 4821, performanceId: 101, sessionId: null, maxUnitPrice: 120000, quantity: 2, paymentMethodId: 7, expiresAt: '2026-09-03T15:00:00+09:00', status: 'ACTIVE', version: 0, seatType: 'RESERVED', seatGrades: [], floors: [], maxFrontNumber: null, adjacentOnly: true, deliveryMethods: [], minSellerReviewScore: null, createdAt: '2026-09-03T10:00:00+09:00', orderId: null, payment: null }

afterEach(() => vi.unstubAllGlobals())

describe('ApiAgentCreatePage', () => {
  it('공연과 활성 카드를 선택해 멱등키가 포함된 자동구매를 등록한다', async () => {
    const requests: { url: string; init?: RequestInit }[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input); requests.push({ url, init })
      if (url.includes('/api/performances?')) return new Response(JSON.stringify({ items: [performance], nextCursor: null, hasNext: false }))
      if (url.endsWith('/api/payment-methods')) return new Response(JSON.stringify({ items: [method], nextCursor: null, hasNext: false }))
      if (url.endsWith('/api/automatic-purchases')) return new Response(JSON.stringify(agent), { status: 201 })
      return new Response(null, { status: 404 })
    }))
    const user = userEvent.setup()
    render(<MemoryRouter><ApiAgentCreatePage /></MemoryRouter>)

    await user.selectOptions(await screen.findByLabelText('공연'), '101')
    await user.selectOptions(screen.getByLabelText('자동결제 카드'), '7')
    await user.type(screen.getByLabelText('장당 최대가격'), '120000')
    await user.clear(screen.getByLabelText('매수')); await user.type(screen.getByLabelText('매수'), '2')
    await user.click(screen.getByRole('button', { name: '자동구매 등록하기' }))

    await waitFor(() => expect(requests.some(({ url, init }) => url.endsWith('/api/automatic-purchases') && init?.method === 'POST')).toBe(true))
    const request = requests.find(({ url, init }) => url.endsWith('/api/automatic-purchases') && init?.method === 'POST')!
    expect(new Headers(request.init?.headers).get('Idempotency-Key')).toBeTruthy()
    expect(JSON.parse(String(request.init?.body))).toMatchObject({ performanceId: 101, paymentMethodId: 7, maxUnitPrice: 120000, quantity: 2 })
  })
})

describe('ApiAgentListPage', () => {
  it('ACTIVE 자동구매를 version과 함께 취소하고 목록을 갱신한다', async () => {
    let cancelled = false
    const requests: { url: string; init?: RequestInit }[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input); requests.push({ url, init })
      if (url.includes('/api/automatic-purchases') && init?.method === 'DELETE') { cancelled = true; return new Response(JSON.stringify({ id: 4821, status: 'CANCELLED', version: 1 })) }
      if (url.endsWith('/api/automatic-purchases')) return new Response(JSON.stringify({ items: cancelled ? [] : [agent], nextCursor: null, hasNext: false }))
      if (url.endsWith('/api/performances/101')) return new Response(JSON.stringify(performance))
      return new Response(null, { status: 404 })
    }))
    const user = userEvent.setup()
    render(<MemoryRouter><ApiAgentListPage /></MemoryRouter>)

    const heading = await screen.findByRole('heading', { name: '뮤지컬 데스노트' })
    const swipeButton = screen.getByRole('button', { name: '뮤지컬 데스노트 자동구매 취소' })
    expect(swipeButton).toHaveAttribute('aria-expanded', 'false')
    const swipeSurface = heading.closest('article')!.parentElement!
    fireEvent.touchStart(swipeSurface, { touches: [{ clientX: 240, clientY: 120 }] })
    fireEvent.touchEnd(swipeSurface, { changedTouches: [{ clientX: 150, clientY: 124 }] })
    expect(swipeButton).toHaveAttribute('aria-expanded', 'true')
    await user.click(swipeButton)
    await waitFor(() => expect(requests.some(({ url, init }) => url.includes('/api/automatic-purchases/4821?version=0') && init?.method === 'DELETE')).toBe(true))
    expect(await screen.findByText('자동구매를 취소했습니다.')).toBeInTheDocument()
    expect(screen.getByText(/원하는 공연과 가격 조건으로 자동구매를 시작해보세요/)).toBeInTheDocument()
    expect(screen.queryByText(/멈추려면 취소하고/)).not.toBeInTheDocument()
  })
})

describe('결과를 모르는 재시도가 자동구매를 두 건 만들지 않는다', () => {
  /** 첫 등록만 끊고(서버는 성공했을 수 있다) 두 번째는 통과시킨다. */
  function mockCreate(firstAttempt: () => Response | Promise<never>) {
    const requests: { url: string; init?: RequestInit }[] = []
    let posts = 0
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input); requests.push({ url, init })
      if (url.includes('/api/performances?')) return new Response(JSON.stringify({ items: [performance], nextCursor: null, hasNext: false }))
      if (url.endsWith('/api/payment-methods')) return new Response(JSON.stringify({ items: [method], nextCursor: null, hasNext: false }))
      if (url.endsWith('/api/automatic-purchases') && init?.method === 'POST') {
        posts += 1
        if (posts === 1) return firstAttempt()
        return new Response(JSON.stringify(agent), { status: 201 })
      }
      return new Response(null, { status: 404 })
    }))
    return requests
  }

  async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
    await user.selectOptions(await screen.findByLabelText('공연'), '101')
    await user.selectOptions(screen.getByLabelText('자동결제 카드'), '7')
    await user.type(screen.getByLabelText('장당 최대가격'), '120000')
    await user.clear(screen.getByLabelText('매수')); await user.type(screen.getByLabelText('매수'), '2')
    await user.click(screen.getByRole('button', { name: '자동구매 등록하기' }))
  }

  const postKeys = (requests: { url: string; init?: RequestInit }[]) => requests
    .filter(({ url, init }) => url.endsWith('/api/automatic-purchases') && init?.method === 'POST')
    .map(({ init }) => new Headers(init?.headers).get('Idempotency-Key'))

  it.each([
    ['네트워크가 끊겼을 때', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['서버가 5xx를 줬을 때', () => new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: 'nope' }), { status: 500 })],
  ])('%s 같은 멱등키로 재전송한다', async (_label, firstAttempt) => {
    const requests = mockCreate(firstAttempt as () => Response)
    const user = userEvent.setup()
    render(<MemoryRouter><ApiAgentCreatePage /></MemoryRouter>)
    await fillAndSubmit(user)
    await waitFor(() => expect(postKeys(requests)).toHaveLength(1))

    await user.click(screen.getByRole('button', { name: '자동구매 등록하기' }))
    await waitFor(() => expect(postKeys(requests)).toHaveLength(2))
    const [first, second] = postKeys(requests)
    expect(first).toBeTruthy()
    expect(second).toBe(first)
  })

  it('조건을 바꿔 다시 등록하면 새 멱등키를 쓴다', async () => {
    const requests = mockCreate(() => new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: 'nope' }), { status: 500 }))
    const user = userEvent.setup()
    render(<MemoryRouter><ApiAgentCreatePage /></MemoryRouter>)
    await fillAndSubmit(user)
    await waitFor(() => expect(postKeys(requests)).toHaveLength(1))

    // 매수를 바꾸면 다른 자동구매다 — 같은 키를 쓰면 서버가 본문 불일치로 막는다.
    await user.clear(screen.getByLabelText('매수')); await user.type(screen.getByLabelText('매수'), '1')
    await user.click(screen.getByRole('button', { name: '자동구매 등록하기' }))
    await waitFor(() => expect(postKeys(requests)).toHaveLength(2))
    const [first, second] = postKeys(requests)
    expect(second).not.toBe(first)
  })
})
