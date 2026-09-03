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

function renderPage() {
  return render(<StoreProvider><MemoryRouter initialEntries={['/performances/101']}><App /></MemoryRouter></StoreProvider>)
}

afterEach(() => vi.restoreAllMocks())

describe('PerformanceDetailPage', () => {
  it('loads the public performance detail and upcoming sessions', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      return new Response(JSON.stringify(url.includes('/sessions') ? sessions : performance), { status: 200, headers: { 'Content-Type': 'application/json' } })
    })
    renderPage()

    expect(screen.getByRole('status')).toHaveTextContent('공연과 회차를 불러오는 중이에요.')
    expect(await screen.findByRole('heading', { level: 2, name: performance.title })).toBeInTheDocument()
    expect(screen.getByText('1,766석')).toBeInTheDocument()
    expect(screen.getByText('VIP').nextElementSibling).toHaveTextContent('132,000원')
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1)
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101', expect.anything())
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/performances/101/sessions?upcomingOnly=true&limit=100', expect.anything())
  })

  it('changes the selected session and includes it in the search link', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => new Response(JSON.stringify(String(input).includes('/sessions') ? sessions : performance), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    renderPage()
    const second = await screen.findByRole('button', { name: /9\. 25.*14:00/ })
    await user.click(second)
    expect(second).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('link', { name: '선택 회차 티켓 찾기' }).getAttribute('href')).toContain(encodeURIComponent('레미제라블 내한공연'))
  })

  it('shows an empty state when no seller-created session exists', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => new Response(JSON.stringify(String(input).includes('/sessions') ? { items: [], nextCursor: null, hasNext: false } : { ...performance, sessionCount: 0 }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    renderPage()
    expect(await screen.findByText('아직 등록된 예정 회차가 없어요')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '이 공연 티켓 찾기' })).toBeInTheDocument()
  })

  it('redirects a missing performance to the market', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ code: 'PERFORMANCE_NOT_FOUND', message: '공연을 찾을 수 없습니다.' }), { status: 404, headers: { 'Content-Type': 'application/json' } }))
    renderPage()
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: '마켓' })).toBeInTheDocument())
  })
})
