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

const listings = {
  items: [
    {
      listingId: 5120, type: 'DUTCH', performanceId: 101, performanceTitle: performance.title,
      genre: '뮤지컬', sessionId: 733, sessionStartsAt: '2026-09-15T19:30:00+09:00',
      venueName: performance.venueName, seatType: 'RESERVED', seatGrade: 'VIP', floor: 1,
      zone: 'A', rowNo: '12', quantity: 2, sellerAttestedAdjacent: true, delivery: ['PIN'],
      unitPrice: 82000, faceValue: 110000, negotiable: false, status: 'AVAILABLE', version: 0,
      createdAt: '2026-09-08T10:22:31+09:00',
    },
  ], nextCursor: null, hasNext: false,
}

/** 공연 상세는 상세·회차·매물 세 경로를 부른다. 매물은 PERF-BROWSE-002의 경로다. */
function stubCatalog(sessionPage: unknown = sessions, detail: unknown = performance) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input)
    const body = url.includes('/listings') ? listings : url.includes('/sessions') ? sessionPage : detail
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
}

function renderPage() {
  return render(<StoreProvider><MemoryRouter initialEntries={['/performances/101']}><App /></MemoryRouter></StoreProvider>)
}

afterEach(() => vi.restoreAllMocks())

describe('PerformanceDetailPage', () => {
  it('loads the public performance detail and upcoming sessions', async () => {
    stubCatalog()
    renderPage()

    expect(screen.getByRole('status')).toHaveTextContent('공연과 회차를 불러오는 중이에요.')
    expect(await screen.findByRole('heading', { level: 2, name: performance.title })).toBeInTheDocument()
    expect(screen.getByText('1,766석')).toBeInTheDocument()
    // 첫 회차를 말없이 고르면 나머지 회차의 매물이 숨는다. 기본값은 회차 전체다.
    expect(screen.getByRole('button', { name: '전체' })).toHaveAttribute('aria-pressed', 'true')
    // PERF-BROWSE-002: 그 공연의 매물을 검색으로 떠넘기지 않고 여기서 연다.
    expect(await screen.findByRole('region', { name: '이 공연의 매물' })).toBeInTheDocument()
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101/listings?limit=40', expect.anything())
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101', expect.anything())
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101/sessions?upcomingOnly=true&limit=100', expect.anything())
  })

  it('lists every seat grade face value as read-only text', async () => {
    stubCatalog()
    renderPage()
    const grades = within(await screen.findByRole('region', { name: '좌석 등급별 정가' }))
    expect(grades.getByText('VIP').nextElementSibling).toHaveTextContent('132,000원')
    expect(grades.getByText('R').nextElementSibling).toHaveTextContent('110,000원')
    // PERF-BROWSE-002: 등급은 정가를 읽는 축일 뿐이라 누르는 칩으로 그리지 않는다.
    expect(grades.queryByRole('button')).not.toBeInTheDocument()
    // 눌린 것은 회차 전체 하나뿐이다.
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1)
  })

  it('narrows the listing list to the picked session', async () => {
    const user = userEvent.setup()
    stubCatalog()
    renderPage()
    const second = await screen.findByRole('button', { name: /9\. 25.*14:00/ })
    await user.click(second)
    expect(second).toHaveAttribute('aria-pressed', 'true')
    // 회차는 공연에 종속된 축이라 경로 안에서 좁힌다 — 검색 필터로 넘기지 않는다.
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101/listings?sessionId=741&limit=40', expect.anything()))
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
