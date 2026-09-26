import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { StoreProvider } from '../data/store'

const performance = {
  id: 101, title: '레미제라블 내한공연', genre: '뮤지컬', venueName: '블루스퀘어 신한카드홀',
  posterUrl: 'https://example.com/poster.jpg', startsOn: '2026-09-01', endsOn: '2026-09-30',
  seatScale: 1766, seatGradeParsed: true, seatGradePrices: { VIP: 132000, R: 110000 }, sessionCount: 2,
}

const sessions = {
  items: [
    { id: 733, performanceId: 101, startsAt: '2026-09-15T19:30:00+09:00' },
    { id: 741, performanceId: 101, startsAt: '2026-09-25T14:00:00+09:00' },
  ], nextCursor: null, hasNext: false,
}

function listing(listingId: number, sessionId: number, seatGrade: string) {
  return {
    listingId, type: 'NORMAL', performanceId: 101, performanceTitle: performance.title,
    genre: '뮤지컬', sessionId, sessionStartsAt: sessionId === 733 ? '2026-09-15T19:30:00+09:00' : '2026-09-25T14:00:00+09:00',
    venueName: performance.venueName, seatType: 'RESERVED', seatGrade, floor: 1,
    zone: 'A', rowNo: '12', quantity: 2, sellerAttestedAdjacent: true, delivery: ['PIN'],
    unitPrice: 82000 + listingId, faceValue: 110000, negotiable: false, status: 'AVAILABLE', version: 0,
    createdAt: '2026-09-08T10:22:31+09:00',
  }
}

// 회차 733에 VIP 2·R 1, 회차 741에 R 1.
const allListings = [listing(5120, 733, 'VIP'), listing(5121, 733, 'R'), listing(5122, 741, 'R'), listing(5123, 733, 'VIP')]

type ListingPage = { items: unknown[]; nextCursor: string | null; hasNext: boolean }

/** 서버처럼 회차·등급을 쿼리로 받아 좁힌다(PERF-BROWSE-002). */
function listingsFor(url: string): ListingPage {
  const query = new URL(url, 'http://x').searchParams
  const sessionId = query.get('sessionId')
  const seatGrade = query.get('seatGrade')
  return {
    items: allListings.filter((item) => (sessionId === null || String(item.sessionId) === sessionId) && (seatGrade === null || item.seatGrade === seatGrade)),
    nextCursor: null,
    hasNext: false,
  }
}

/** 공연 상세는 상세·회차·매물 세 경로를 부른다. 매물은 PERF-BROWSE-002의 경로다. */
function stubCatalog(
  sessionPage: unknown = sessions,
  detail: unknown = performance,
  listingsPage: (url: string) => ListingPage | Response = listingsFor,
) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input)
    const body = url.includes('/listings') ? listingsPage(url) : url.includes('/sessions') ? sessionPage : detail
    if (body instanceof Response) return body
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
}

function renderPage() {
  return render(<StoreProvider><MemoryRouter initialEntries={['/performances/101']}><App /></MemoryRouter></StoreProvider>)
}

const listingRegion = (name: string) => screen.findByRole('region', { name })
const cardCount = (region: HTMLElement) =>
  new Set(within(region).queryAllByRole('link').map((link) => link.getAttribute('href')).filter((href) => href?.startsWith('/tickets/'))).size

afterEach(() => vi.restoreAllMocks())

describe('PerformanceDetailPage', () => {
  it('loads the public performance detail and upcoming sessions', async () => {
    stubCatalog()
    renderPage()

    expect(screen.getByRole('status')).toHaveTextContent('공연과 회차를 불러오는 중이에요.')
    expect(await screen.findByRole('heading', { level: 2, name: performance.title })).toBeInTheDocument()
    expect(screen.getByText('1,766석')).toBeInTheDocument()
    // 첫 회차를 말없이 고르면 나머지 회차의 매물이 숨는다. 기본값은 회차 전체다.
    expect(within(screen.getByRole('group', { name: '공연 회차' })).getByRole('button', { name: '전체' })).toHaveAttribute('aria-pressed', 'true')
    // PERF-BROWSE-002: 그 공연의 매물을 검색으로 떠넘기지 않고 여기서 연다.
    expect(await screen.findByRole('region', { name: '이 공연의 매물' })).toBeInTheDocument()
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101/listings?limit=20', expect.anything())
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101', expect.anything())
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101/sessions?upcomingOnly=true&limit=100', expect.anything())
  })

  it('puts each seat grade with its face value right under the sessions', async () => {
    stubCatalog()
    renderPage()
    const group = await screen.findByRole('group', { name: '좌석 등급' })
    expect(within(group).getByRole('button', { name: '전체' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(group).getByRole('button', { name: /^VIP/ })).toHaveTextContent('정가 132,000원')
    expect(within(group).getByRole('button', { name: /^R/ })).toHaveTextContent('정가 110,000원')
    // 페이지로 받으므로 등급별 전체 수를 모른다 — 적지 않는다.
    expect(group).not.toHaveTextContent('매물')
    // 회차 섹션 바로 다음, 매물 목록 앞이다.
    const gradeSection = screen.getByRole('region', { name: '좌석 등급' })
    expect(screen.getByRole('region', { name: '회차' }).nextElementSibling).toBe(gradeSection)
    expect(gradeSection.nextElementSibling).toBe(await listingRegion('이 공연의 매물'))
    // 정가는 선택 행 안으로 올라갔다 — 아래의 읽기 전용 표는 없다.
    expect(screen.queryByRole('region', { name: '좌석 등급별 정가' })).not.toBeInTheDocument()
  })

  it('asks the server for the picked seat grade', async () => {
    const user = userEvent.setup()
    stubCatalog()
    renderPage()
    const group = await screen.findByRole('group', { name: '좌석 등급' })
    await waitFor(async () => expect(cardCount(await listingRegion('이 공연의 매물'))).toBe(4))
    await user.click(within(group).getByRole('button', { name: /^VIP/ }))
    expect(within(group).getByRole('button', { name: /^VIP/ })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101/listings?seatGrade=VIP&limit=20', expect.anything()))
    const region = await listingRegion('VIP 매물')
    await waitFor(() => expect(cardCount(region)).toBe(2))
    expect(within(region).getByText('2건')).toBeInTheDocument()
  })

  it('keeps the seat grade across sessions and shows an empty state with the grade handed to the agent form', async () => {
    const user = userEvent.setup()
    stubCatalog()
    renderPage()
    const group = await screen.findByRole('group', { name: '좌석 등급' })
    await user.click(within(group).getByRole('button', { name: /^R/ }))
    await user.click(screen.getByRole('button', { name: /9\. 25.*14:00/ }))

    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101/listings?sessionId=741&seatGrade=R&limit=20', expect.anything()))
    const region = await listingRegion('이 회차의 R 매물')
    await waitFor(() => expect(cardCount(region)).toBe(1))
    expect(within(group).getByRole('button', { name: /^R/ })).toHaveAttribute('aria-pressed', 'true')

    // 이 회차에 VIP는 없다.
    await user.click(within(group).getByRole('button', { name: /^VIP/ }))
    const empty = await listingRegion('이 회차의 VIP 매물')
    expect(await within(empty).findByText('이 조건의 매물이 없어요')).toBeInTheDocument()
    // 자동구매 폼은 seatGrade 쿼리를 받는다(ApiAgentCreatePage).
    expect(within(empty).getByRole('link', { name: '자동구매 걸기' })).toHaveAttribute('href', '/agents/new?performance=101&seatGrade=VIP')
  })

  it('shows one face value line instead of a picker when the performance has a single grade', async () => {
    stubCatalog(sessions, { ...performance, seatGradePrices: { 전석: 99000 } })
    renderPage()
    const section = await screen.findByRole('region', { name: '좌석 등급' })
    expect(section).toHaveTextContent('전석')
    expect(section).toHaveTextContent('정가 99,000원')
    expect(within(section).queryByRole('button')).not.toBeInTheDocument()
  })

  it('draws no seat grade picker when the grades could not be parsed', async () => {
    stubCatalog(sessions, { ...performance, seatGradeParsed: false, seatGradePrices: {} })
    renderPage()
    expect(await screen.findByRole('region', { name: '이 공연의 매물' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '좌석 등급' })).not.toBeInTheDocument()
  })

  it('appends the next page with 더 보기 and keeps the grade on the cursor request', async () => {
    const user = userEvent.setup()
    stubCatalog(sessions, performance, (url) => {
      const query = new URL(url, 'http://x').searchParams
      return query.get('cursor') === null
        ? { items: [listing(1, 733, query.get('seatGrade') ?? 'VIP')], nextCursor: 'p2', hasNext: true }
        : { items: [listing(2, 733, query.get('seatGrade') ?? 'VIP')], nextCursor: null, hasNext: false }
    })
    renderPage()
    const group = await screen.findByRole('group', { name: '좌석 등급' })
    await user.click(within(group).getByRole('button', { name: /^VIP/ }))
    const region = await listingRegion('VIP 매물')
    const more = await within(region).findByRole('button', { name: '더 보기' })
    // 다음 페이지가 남아 있으면 받은 수를 전부처럼 적지 않는다.
    expect(within(region).queryByText(/^\d+건$/)).not.toBeInTheDocument()
    await user.click(more)
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101/listings?seatGrade=VIP&cursor=p2&limit=20', expect.anything()))
    await waitFor(() => expect(cardCount(region)).toBe(2))
    expect(within(region).queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
    expect(within(region).getByText('2건')).toBeInTheDocument()
  })

  it('keeps the received listings when the next page fails and retries in place', async () => {
    const user = userEvent.setup()
    let failNext = true
    stubCatalog(sessions, performance, (url) => {
      const cursor = new URL(url, 'http://x').searchParams.get('cursor')
      if (cursor === null) return { items: [listing(1, 733, 'VIP')], nextCursor: 'p2', hasNext: true }
      if (failNext) {
        failNext = false
        return new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: '잠시 후 다시 시도해 주세요.' }), { status: 500, headers: { 'Content-Type': 'application/json' } })
      }
      return { items: [listing(2, 733, 'R')], nextCursor: null, hasNext: false }
    })
    renderPage()
    const region = await listingRegion('이 공연의 매물')
    await user.click(await within(region).findByRole('button', { name: '더 보기' }))
    expect(await within(region).findByText('다음 매물을 불러오지 못했어요.')).toBeInTheDocument()
    expect(cardCount(region)).toBe(1)
    await user.click(within(region).getByRole('button', { name: '다시 시도' }))
    await waitFor(() => expect(cardCount(region)).toBe(2))
  })

  it('narrows the listing list to the picked session', async () => {
    const user = userEvent.setup()
    stubCatalog()
    renderPage()
    const second = await screen.findByRole('button', { name: /9\. 25.*14:00/ })
    await user.click(second)
    expect(second).toHaveAttribute('aria-pressed', 'true')
    // 회차는 공연에 종속된 축이라 경로 안에서 좁힌다 — 검색 필터로 넘기지 않는다.
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101/listings?sessionId=741&limit=20', expect.anything()))
    expect(await screen.findByRole('region', { name: '이 회차의 매물' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: '티켓 검색' }).some((link) => link.getAttribute('href')?.includes(encodeURIComponent('레미제라블 내한공연')))).toBe(true)
  })

  it('shows an empty state when no seller-created session exists', async () => {
    stubCatalog({ items: [], nextCursor: null, hasNext: false }, { ...performance, sessionCount: 0 })
    renderPage()
    expect(await screen.findByText('아직 등록된 예정 회차가 없어요')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: '티켓 검색' }).length).toBeGreaterThan(0)
  })

  it('offers a temporary wishlist link only after a successful wish', async () => {
    const user = userEvent.setup()
    stubCatalog()
    renderPage()

    const wishButton = await screen.findByRole('button', { name: '찜하기' })
    await user.click(wishButton)
    expect(await screen.findByRole('link', { name: '찜 목록 보기' })).toHaveAttribute('href', '/my/wishlist')

    await user.click(screen.getByRole('button', { name: '찜함' }))
    expect(screen.queryByRole('link', { name: '찜 목록 보기' })).not.toBeInTheDocument()
  })

  it('redirects a missing performance to the market', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ code: 'PERFORMANCE_NOT_FOUND', message: '공연을 찾을 수 없습니다.' }), { status: 404, headers: { 'Content-Type': 'application/json' } }))
    renderPage()
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: '마켓' })).toBeInTheDocument())
  })
})
