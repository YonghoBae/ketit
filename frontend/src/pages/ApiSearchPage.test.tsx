import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ApiSearchPage from './ApiSearchPage'

const listing = {
  listingId: 31, performanceId: 7, sessionId: 9, sessionStartsAt: '2026-09-20T19:30:00+09:00',
  type: 'NORMAL', seatType: 'RESERVED', seatGrade: 'VIP', floor: 1, zone: null, rowNo: 'A',
  quantity: 2, sellerAttestedAdjacent: true, delivery: ['PIN'], faceValue: 150000,
  negotiable: false, status: 'AVAILABLE', version: 1, createdAt: '2026-09-01T00:00:00+09:00',
  performanceTitle: '아이유 콘서트', venueName: 'KETIT 홀', unitPrice: 120000,
}

const performance = {
  id: 7, title: '아이유 콘서트', genre: '콘서트', venueName: 'KETIT 홀', posterUrl: null,
  startsOn: '2026-09-20', endsOn: '2026-09-21', seatScale: 1000, seatGradeParsed: true,
  seatGradePrices: { VIP: 150000 }, sessionCount: 1,
}

const chatResponse = {
  interpretation: {
    chips: [
      { filter: 'keyword', value: '아이유', label: '검색어 · 아이유', source: 'performanceQuery' },
      { filter: 'adjacentOnly', value: true, label: '2매 연석', source: 'query' },
    ],
    filters: {
      dateFrom: null, dateTo: null, time: null, seatTypes: [], seatGrades: [], floors: [], zones: [],
      maxFrontNumber: null, quantity: 2, adjacentOnly: true, keyword: '아이유', deliveryMethods: [], sort: 'PRICE_ASC',
    },
  },
  unsupportedExpressions: [{ expression: '좋은 자리', reason: 'NO_CRITERION' }],
  unresolvedValues: [], fallback: null,
  search: { items: [listing], nextCursor: null, hasNext: false, clearedSelections: [] },
}

afterEach(() => vi.unstubAllGlobals())

describe('ApiSearchPage', () => {
  it('자연어를 POST로 해석하고, 칩을 끄면 남은 필터로 GET 재검색한다', async () => {
    const requests: { url: string; init?: RequestInit }[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      requests.push({ url, init })
      if (url.includes('/api/search/chat')) return new Response(JSON.stringify(chatResponse), { status: 200 })
      if (url.includes('/api/search/listings')) {
        return new Response(JSON.stringify({ items: [listing], nextCursor: null, hasNext: false, clearedSelections: [] }), { status: 200 })
      }
      if (url.includes('/api/performances/7')) return new Response(JSON.stringify(performance), { status: 200 })
      return new Response(null, { status: 404 })
    }))

    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/search?q=아이유+좋은+자리']}><ApiSearchPage /></MemoryRouter>)

    expect(await screen.findByRole('button', { name: '검색어 · 아이유' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/적용하지 못한 표현: 좋은 자리/)).toBeInTheDocument()
    expect(await screen.findByText('아이유 콘서트')).toBeInTheDocument()
    const post = requests.find(({ url }) => url.includes('/api/search/chat'))
    expect(post?.init?.method).toBe('POST')
    expect(new Headers(post?.init?.headers).get('Authorization')).toBe('Bearer mock-token')

    await user.click(screen.getByRole('button', { name: '2매 연석' }))
    await waitFor(() => expect(requests.some(({ url }) => url.includes('/api/search/listings'))).toBe(true))
    const get = requests.find(({ url }) => url.includes('/api/search/listings'))!.url
    expect(get).toContain('keyword=%EC%95%84%EC%9D%B4%EC%9C%A0')
    expect(get).not.toContain('adjacentOnly')
  })

  it('200자를 넘는 검색어는 요청하지 않고 입력 오류를 안내한다', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    render(<MemoryRouter initialEntries={[`/search?q=${'가'.repeat(201)}`]}><ApiSearchPage /></MemoryRouter>)

    expect(screen.getByRole('alert')).toHaveTextContent('검색어는 200자 이하로 입력해주세요.')
    expect(screen.getByRole('searchbox')).toHaveAttribute('maxlength', '200')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('검색 과정에서 사라진 선택 조건을 자동 해제했다고 알린다', async () => {
    const response = {
      ...chatResponse,
      search: {
        ...chatResponse.search,
        clearedSelections: [{ filter: 'seatGrades', value: 'VIP', reason: 'OPTION_DISAPPEARED' }],
      },
    }
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/api/search/chat')) return new Response(JSON.stringify(response), { status: 200 })
      if (url.includes('/api/performances/7')) return new Response(JSON.stringify(performance), { status: 200 })
      return new Response(null, { status: 404 })
    }))

    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ApiSearchPage /></MemoryRouter>)

    expect(await screen.findByText('선택할 수 없어진 조건 1개를 자동으로 해제하고 다시 검색했어요.')).toBeInTheDocument()
  })
})
