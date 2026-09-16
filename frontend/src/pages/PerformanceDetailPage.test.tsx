import { render, screen, waitFor } from '@testing-library/react'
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
    // 등급은 골라서 보는 축이다 — 첫 등급이 기본 선택이고 정가는 그 옆에 한 줄로 붙는다.
    expect(screen.getByRole('button', { name: 'VIP' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('132,000원')).toBeInTheDocument()
    expect(screen.queryByText('110,000원')).not.toBeInTheDocument()
    // 눌린 것은 회차 전체와 첫 등급 둘뿐이다.
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(2)
    // 첫 회차를 말없이 고르면 나머지 회차의 매물이 숨는다. 기본값은 회차 전체다.
    expect(screen.getByRole('button', { name: /회차.*전체/ })).toHaveAttribute('aria-pressed', 'true')
    // PERF-BROWSE-002: 그 공연의 매물을 검색으로 떠넘기지 않고 여기서 연다.
    expect(await screen.findByRole('region', { name: '이 공연의 매물' })).toBeInTheDocument()
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101/listings?limit=40', expect.anything())
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101', expect.anything())
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101/sessions?upcomingOnly=true&limit=100', expect.anything())
  })

  it('shows the face value of the picked seat grade without narrowing the listings', async () => {
    const user = userEvent.setup()
    stubCatalog()
    renderPage()
    const r = await screen.findByRole('button', { name: 'R' })
    await user.click(r)
    expect(r).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('110,000원')).toBeInTheDocument()
    // PERF-BROWSE-002: 등급은 정가를 읽는 축일 뿐이라 매물 목록을 다시 부르지 않는다.
    expect(globalThis.fetch).not.toHaveBeenCalledWith(expect.stringContaining('seatGrade'), expect.anything())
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
    expect(screen.getByRole('link', { name: '조건 걸어 검색하기' }).getAttribute('href')).toContain(encodeURIComponent('레미제라블 내한공연'))
  })

  it('shows an empty state when no seller-created session exists', async () => {
    stubCatalog({ items: [], nextCursor: null, hasNext: false }, { ...performance, sessionCount: 0 })
    renderPage()
    expect(await screen.findByText('아직 등록된 예정 회차가 없어요')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '조건 걸어 검색하기' })).toBeInTheDocument()
  })

  it('redirects a missing performance to the market', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ code: 'PERFORMANCE_NOT_FOUND', message: '공연을 찾을 수 없습니다.' }), { status: 404, headers: { 'Content-Type': 'application/json' } }))
    renderPage()
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: '마켓' })).toBeInTheDocument())
  })
})
