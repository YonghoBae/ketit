import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { tradeApi } from '../api/commerce'
import ApiAgentCreatePage from './ApiAgentCreatePage'
import ApiAgentListPage from './ApiAgentListPage'

const performance = { id: 101, title: '뮤지컬 데스노트', genre: '뮤지컬', venueName: '충무아트센터', posterUrl: null, startsOn: '2026-09-10', endsOn: '2026-09-20', seatScale: 1000, seatGradeParsed: true, seatGradePrices: { VIP: 150000 }, sessionCount: 2 }
const method = { id: 7, issuerCode: '41', cardType: '신용', maskedNumber: '100576******8098', alias: '신한 자동결제', status: 'ACTIVE', version: 0, revocation: 'NONE' }
const agent = { id: 4821, performanceId: 101, sessionId: null, maxUnitPrice: 120000, quantity: 2, paymentMethodId: 7, expiresAt: '2026-09-03T15:00:00+09:00', status: 'ACTIVE', version: 0, seatType: 'RESERVED', seatGrades: [], floors: [], maxFrontNumber: null, adjacentOnly: true, deliveryMethods: [], minSellerReviewScore: null, createdAt: '2026-09-03T10:00:00+09:00', orderId: null, payment: null }

/** 공연은 이제 select가 아니라 검색으로 고른다. 목록을 미리 받아 두지 않는다. */
async function pickPerformance(user: ReturnType<typeof userEvent.setup>, title = '뮤지컬 데스노트') {
  await user.type(await screen.findByLabelText('공연 검색'), title)
  await user.click(await screen.findByRole('button', { name: new RegExp(title) }))
}

/** 자동결제 카드는 이제 select가 아니라 OptionPicker(바텀시트)로 고른다. */
async function pickCard(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /^자동결제 카드/ }))
  await user.click(await screen.findByRole('button', { name: /신한 자동결제/ }))
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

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

    await pickPerformance(user)
    await pickCard(user)
    await user.type(screen.getByLabelText('장당 최대가격'), '120000')
    await user.clear(screen.getByLabelText('매수')); await user.type(screen.getByLabelText('매수'), '2')
    await user.click(screen.getByRole('button', { name: '자동구매 등록하기' }))

    await waitFor(() => expect(requests.some(({ url, init }) => url.endsWith('/api/automatic-purchases') && init?.method === 'POST')).toBe(true))
    const request = requests.find(({ url, init }) => url.endsWith('/api/automatic-purchases') && init?.method === 'POST')!
    expect(new Headers(request.init?.headers).get('Idempotency-Key')).toBeTruthy()
    expect(JSON.parse(String(request.init?.body))).toMatchObject({ performanceId: 101, paymentMethodId: 7, maxUnitPrice: 120000, quantity: 2 })
  })

  // 예전에는 목록 100건을 미리 받아 select에 넣었다. 개발서버 공연이 2,724건이라
  // 101번째부터는 고를 방법이 아예 없었다(실측 2026-09-22).
  it('목록 앞쪽에 없는 공연도 검색해서 고른다', async () => {
    const far = { ...performance, id: 2700, title: '인사이드 미', venueName: 'JTN 아트홀' }
    const requests: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input); requests.push(url)
      if (url.includes('/api/performances?')) {
        // 검색어가 실려야만 그 공연이 돌아온다. 전체 목록에는 없는 공연이다.
        const items = url.includes(encodeURIComponent('인사이드')) ? [far] : []
        return new Response(JSON.stringify({ items, nextCursor: null, hasNext: false }))
      }
      if (url.endsWith('/api/payment-methods')) return new Response(JSON.stringify({ items: [method], nextCursor: null, hasNext: false }))
      if (url.endsWith('/api/automatic-purchases')) return new Response(JSON.stringify({ ...agent, performanceId: 2700 }), { status: 201 })
      return new Response(null, { status: 404 })
    }))
    const user = userEvent.setup()
    render(<MemoryRouter><ApiAgentCreatePage /></MemoryRouter>)

    // 화면을 열자마자 공연을 통째로 받아 오지 않는다.
    await screen.findByLabelText('공연 검색')
    expect(requests.some((url) => url.includes('/api/performances?'))).toBe(false)

    await pickPerformance(user, '인사이드 미')
    await pickCard(user)
    await user.type(screen.getByLabelText('장당 최대가격'), '5000')
    await user.click(screen.getByRole('button', { name: '자동구매 등록하기' }))

    await waitFor(() => expect(requests.some((url) => url.endsWith('/api/automatic-purchases'))).toBe(true))
  })

  // ShowCard는 button이라 select의 required를 대신할 수 없다. 공연을 고르지 않고
  // 제출하면 Number('')가 performanceId: 0을 실어 서버 왕복 422가 됐었다 — 화면에서 막는다.
  it('공연을 고르지 않으면 제출을 막고 안내한다', async () => {
    const requests: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input); requests.push(url)
      if (url.endsWith('/api/payment-methods')) return new Response(JSON.stringify({ items: [method], nextCursor: null, hasNext: false }))
      if (url.endsWith('/api/automatic-purchases')) return new Response(JSON.stringify(agent), { status: 201 })
      return new Response(null, { status: 404 })
    }))
    const user = userEvent.setup()
    render(<MemoryRouter><ApiAgentCreatePage /></MemoryRouter>)

    await pickCard(user)
    await user.type(screen.getByLabelText('장당 최대가격'), '120000')
    await user.click(screen.getByRole('button', { name: '자동구매 등록하기' }))

    expect(await screen.findByText('구매할 공연을 선택해주세요.')).toBeInTheDocument()
    expect(requests.some((url) => url.endsWith('/api/automatic-purchases'))).toBe(false)
  })

  it('검색 결과가 없으면 그렇게 말한다', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/api/performances?')) return new Response(JSON.stringify({ items: [], nextCursor: null, hasNext: false }))
      if (url.endsWith('/api/payment-methods')) return new Response(JSON.stringify({ items: [method], nextCursor: null, hasNext: false }))
      return new Response(null, { status: 404 })
    }))
    const user = userEvent.setup()
    render(<MemoryRouter><ApiAgentCreatePage /></MemoryRouter>)

    await user.type(await screen.findByLabelText('공연 검색'), '없는공연')
    expect(await screen.findByText(/검색 결과가 없어요/)).toBeInTheDocument()
  })

  it('OS 기본 드롭다운과 달력을 쓰지 않는다', async () => {
    vi.spyOn(tradeApi, 'paymentMethods').mockResolvedValue({ items: [method], nextCursor: null, hasNext: false } as never)
    const { container } = render(<MemoryRouter><ApiAgentCreatePage /></MemoryRouter>)
    await screen.findByLabelText('공연 검색')
    expect(container.querySelector('select')).toBeNull()
    expect(container.querySelector('input[type="datetime-local"]')).toBeNull()
  })

  it('기다릴 시간을 고르면 그 선택이 화면에 남는다', async () => {
    vi.spyOn(tradeApi, 'paymentMethods').mockResolvedValue({ items: [method], nextCursor: null, hasNext: false } as never)
    const user = userEvent.setup()
    render(<MemoryRouter><ApiAgentCreatePage /></MemoryRouter>)
    await screen.findByLabelText('공연 검색')
    await user.click(screen.getByRole('radio', { name: '3시간' }))
    expect(screen.getByRole('radio', { name: '3시간' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: '1시간' })).toHaveAttribute('aria-checked', 'false')
  })
})

describe('티켓 상세에서 들어온 자동구매 등록', () => {
  const source = {
    listingId: 777, sellerId: 9, sellerNickname: 'test', sellerReviewScore: null, performanceId: 101, sessionId: 31,
    sessionStartsAt: '2026-09-28T14:00:00+09:00', type: 'DUTCH', seatType: 'RESERVED', seatGrade: 'VIP석', floor: 1,
    zone: 'A', rowNo: '1', seatNumbers: [1], entryNo: null, quantity: 2, sellerAttestedAdjacent: false, delivery: ['PIN'],
    faceValue: 50000, currentUnitPrice: 12000, discountRate: 76, negotiable: false, offerAvailable: false,
    minOfferedPrice: null, remainingOfferCount: null, description: null, status: 'AVAILABLE', version: 0,
    createdAt: '2026-09-23T10:00:00+09:00', pricedAt: '2026-09-23T10:00:00+09:00',
    dutch: { startPrice: 40000, floorPrice: 1000, stepAmount: 1000, stepIntervalMin: 10, startedAt: '2026-09-23T09:00:00+09:00', nextDropAt: '2026-09-23T10:10:00+09:00', nextUnitPrice: 11000 },
  }

  function stubApi(requests: { url: string; init?: RequestInit }[]) {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input); requests.push({ url, init })
      if (url.endsWith('/api/performances/101')) return new Response(JSON.stringify(performance))
      if (url.endsWith('/api/listings/777')) return new Response(JSON.stringify(source))
      if (url.endsWith('/api/payment-methods')) return new Response(JSON.stringify({ items: [method], nextCursor: null, hasNext: false }))
      if (url.endsWith('/api/automatic-purchases')) return new Response(JSON.stringify(agent), { status: 201 })
      return new Response(null, { status: 404 })
    }))
  }

  const posted = (requests: { url: string; init?: RequestInit }[]) => {
    const request = requests.find(({ url, init }) => url.endsWith('/api/automatic-purchases') && init?.method === 'POST')
    return request && JSON.parse(String(request.init?.body))
  }

  it('매물의 공연·회차·등급·층·매수를 채워 보낸다. 구역은 보내지 않는다', async () => {
    const requests: { url: string; init?: RequestInit }[] = []
    stubApi(requests)
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/agents?listing=777']}><ApiAgentCreatePage /></MemoryRouter>)

    // 공연은 검색 없이 이미 골라져 있다.
    expect(await screen.findByRole('button', { name: '다른 공연 고르기' })).toBeInTheDocument()
    expect(screen.getByText('뮤지컬 데스노트')).toBeInTheDocument()
    expect(screen.queryByLabelText('공연 검색')).not.toBeInTheDocument()
    expect(screen.getByLabelText('매수')).toHaveValue(2)
    expect(screen.getByRole('checkbox', { name: /이 티켓과 같은 좌석 조건으로 찾기/ })).toBeChecked()
    expect(screen.getByText('지금 가격 12,000원')).toBeInTheDocument()

    await pickCard(user)
    await user.type(screen.getByLabelText('장당 최대가격'), '9000')
    await user.click(screen.getByRole('button', { name: '자동구매 등록하기' }))

    await waitFor(() => expect(posted(requests)).toBeTruthy())
    const body = posted(requests)
    expect(body).toMatchObject({ performanceId: 101, sessionId: 31, seatType: 'RESERVED', seatGrades: ['VIP석'], floors: [1], quantity: 2, maxUnitPrice: 9000 })
    expect(body).not.toHaveProperty('zone')
  })

  it('지금 가격 이상이면 바로 구매될 수 있다고 말하고, 좌석 조건을 풀면 제한 없이 보낸다', async () => {
    const requests: { url: string; init?: RequestInit }[] = []
    stubApi(requests)
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/agents?listing=777']}><ApiAgentCreatePage /></MemoryRouter>)

    await user.type(await screen.findByLabelText('장당 최대가격'), '12000')
    expect(screen.getByText('지금 가격(12,000원) 이상이라 등록하자마자 구매될 수 있어요.')).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: /이 티켓과 같은 좌석 조건으로 찾기/ }))
    await pickCard(user)
    await user.click(screen.getByRole('button', { name: '자동구매 등록하기' }))

    await waitFor(() => expect(posted(requests)).toBeTruthy())
    expect(posted(requests)).toMatchObject({ performanceId: 101, sessionId: null, seatGrades: [], floors: [] })
  })

  it('매물을 못 읽으면 빈 폼으로 등록을 이어 간다', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/api/payment-methods')) return new Response(JSON.stringify({ items: [method], nextCursor: null, hasNext: false }))
      return new Response(JSON.stringify({ code: 'NOT_FOUND' }), { status: 404 })
    }))
    render(<MemoryRouter initialEntries={['/agents?listing=777']}><ApiAgentCreatePage /></MemoryRouter>)
    expect(await screen.findByLabelText('공연 검색')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /같은 좌석 조건/ })).not.toBeInTheDocument()
  })
})

describe('ApiAgentListPage', () => {
  it('version 충돌이 나면 목록을 새로 받아 다음 시도가 최신 version을 쓴다', async () => {
    // 목록을 받은 뒤 다른 탭이나 자동 매칭이 version을 올린다.
    let serverVersion = 0
    const patched: (number | undefined)[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/api/automatic-purchases/4821/extend')) {
        const sent = JSON.parse(String(init?.body)) as { version?: number }
        patched.push(sent.version)
        if (sent.version !== serverVersion) {
          return new Response(
            JSON.stringify({ code: 'VERSION_CONFLICT', message: '다른 곳에서 먼저 변경됐습니다.', fieldErrors: [] }),
            { status: 409, headers: { 'content-type': 'application/json' } })
        }
        return new Response(JSON.stringify({ ...agent, version: serverVersion + 1 }))
      }
      if (url.endsWith('/api/automatic-purchases')) {
        return new Response(JSON.stringify({ items: [{ ...agent, version: serverVersion }], nextCursor: null, hasNext: false }))
      }
      if (url.endsWith('/api/performances/101')) return new Response(JSON.stringify(performance))
      return new Response(null, { status: 404 })
    }))
    const user = userEvent.setup()
    render(<MemoryRouter><ApiAgentListPage /></MemoryRouter>)

    // 화면이 version 0을 들고 있는 동안 서버 쪽이 3으로 올라간다.
    await screen.findByRole('heading', { name: '뮤지컬 데스노트' })
    serverVersion = 3
    await user.click(await screen.findByRole('button', { name: '뮤지컬 데스노트 1시간 연장' }))

    // 409를 사용자에게 보여 주되, 목록은 새로 받아 둬야 한다.
    await screen.findByRole('alert')
    await waitFor(() => expect(patched).toHaveLength(1))

    // 같은 버튼을 다시 누르면 낡은 version이 아니라 방금 받아 온 version이 나가야 한다.
    await user.click(screen.getByRole('button', { name: '뮤지컬 데스노트 1시간 연장' }))
    await waitFor(() => expect(patched).toHaveLength(2))
    expect(patched[1]).toBe(3)
    expect(patched[1]).not.toBe(patched[0])
    expect(await screen.findByText('만료 시각을 1시간 뒤로 연장했습니다.')).toBeInTheDocument()
  })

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

    await screen.findByRole('heading', { name: '뮤지컬 데스노트' })
    // 취소는 카드 버튼 → 확인 모달을 거친다(스와이프는 이제 없다).
    await user.click(screen.getByRole('button', { name: '뮤지컬 데스노트 자동구매 취소' }))
    await user.click(await screen.findByRole('button', { name: '취소할게요' }))
    await waitFor(() => expect(requests.some(({ url, init }) => url.includes('/api/automatic-purchases/4821?version=0') && init?.method === 'DELETE')).toBe(true))
    expect(await screen.findByText('자동구매를 취소했습니다.')).toBeInTheDocument()
    expect(screen.getByText('지금 기다리는 자동구매가 없어요.')).toBeInTheDocument()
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
    await pickPerformance(user)
    await pickCard(user)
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

  // 만료 기준 시각을 제출 때마다 다시 읽으면 분이 넘어가는 순간 본문이 달라지고, 달라진
  // 지문이 새 멱등키를 뽑는다 — 첫 POST가 서버엔 닿았다면 자동구매가 두 건 생긴다.
  it('재시도가 분 경계를 넘어도 같은 멱등키와 같은 만료 시각을 보낸다', async () => {
    const requests = mockCreate(() => new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: 'nope' }), { status: 500 }))
    const user = userEvent.setup()
    render(<MemoryRouter><ApiAgentCreatePage /></MemoryRouter>)
    await fillAndSubmit(user)
    await waitFor(() => expect(postKeys(requests)).toHaveLength(1))

    const realNow = Date.now.bind(Date)
    vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 90_000)
    await user.click(screen.getByRole('button', { name: '자동구매 등록하기' }))
    await waitFor(() => expect(postKeys(requests)).toHaveLength(2))

    const [first, second] = postKeys(requests)
    expect(first).toBeTruthy()
    expect(second).toBe(first)
    const expiries = requests
      .filter(({ url, init }) => url.endsWith('/api/automatic-purchases') && init?.method === 'POST')
      .map(({ init }) => JSON.parse(String(init?.body)).expiresAt)
    expect(expiries[1]).toBe(expiries[0])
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
