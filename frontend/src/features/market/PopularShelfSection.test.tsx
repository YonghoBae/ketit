import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, RouterProvider, createMemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PopularShelfSection from './PopularShelfSection'

function item(performanceId: number) {
  return {
    performanceId,
    title: `공연 ${performanceId}`,
    genre: '뮤지컬',
    venueName: '연남스페이스',
    posterUrl: null,
    startsOn: '2026-12-01',
    endsOn: '2026-12-31',
    viewerCount: 10,
    listingCount: 3,
    dutchListingCount: 0,
    lowestNormalPrice: 38000,
    lowestUnitPrice: 36689,
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status })
}

/**
 * genre 목록·popular 두 엔드포인트를 URL로 갈라 응답한다.
 *
 * **장르 분기를 먼저 본다.** 순위 장르 목록은 `/api/performances/popular/genres`라
 * `/api/performances/popular`를 문자열로 포함한다 — 순서가 바뀌면 장르 요청이 순위 응답을 받는다.
 */
function stubFetch(popular: () => Response) {
  const fetchMock = vi.fn((url: string) => {
    if (url.includes('/api/performances/popular/genres')) {
      return Promise.resolve(json({ items: [{ genre: '뮤지컬', performanceCount: 12 }] }))
    }
    return Promise.resolve(popular())
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/**
 * 순위 조회만 센다. 장르 목록은 `/api/performances/popular/genres`라 같은 접두사를 갖는다 —
 * 단순 `includes`로 세면 장르 요청까지 순위 호출로 잡힌다.
 */
const isPopularCall = (url: string) =>
  url.includes('/api/performances/popular') && !url.includes('/api/performances/popular/genres')

afterEach(() => vi.unstubAllGlobals())

describe('PopularShelfSection', () => {
  it('5건 미만이어도 공연 카드와 장르 칩을 표시한다', async () => {
    stubFetch(() => json({ items: [1, 2, 3, 4].map(item), windowHours: 24 }))
    render(<MemoryRouter><PopularShelfSection /></MemoryRouter>)

    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
    expect(screen.getAllByRole('link', { name: /공연 \d/ })).toHaveLength(4)
    expect(screen.getByRole('heading', { name: '인기 순위' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: '장르' })).toBeInTheDocument()
  })

  it('5건 이상이면 선반과 순위 번호를 그린다', async () => {
    stubFetch(() => json({ items: [1, 2, 3, 4, 5].map(item), windowHours: 24 }))
    render(<MemoryRouter><PopularShelfSection /></MemoryRouter>)

    expect(await screen.findByRole('heading', { name: '인기 순위' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /공연 \d/ })).toHaveLength(5)
    // 순위 번호 1~5가 각 카드 위에 겹쳐 그려진다. getByText('1')로 잡으면 장르 칩 건수처럼
    // 화면의 다른 "1"과 부딪혀 전체 실행에서만 깨진다 — 순위 배지의 이름으로 잡는다.
    expect(screen.getByLabelText('1위')).toBeInTheDocument()
    expect(screen.getByLabelText('5위')).toBeInTheDocument()
  })

  it('실패하면 다른 데이터로 갈아타지 않고 오류와 다시 시도를 보여준다', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/api/performances/popular/genres')) return Promise.resolve(json({ items: [] }))
      return Promise.resolve(json({ code: 'INTERNAL_ERROR', message: '실패' }, 500))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<MemoryRouter><PopularShelfSection /></MemoryRouter>)

    expect(await screen.findByText('인기 순위를 불러오지 못했어요.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: '조회수 순 공연 목록' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '인기 순위' })).toBeInTheDocument()

    const popularCalls = () => fetchMock.mock.calls.filter((call) => isPopularCall(call[0] as string)).length
    expect(popularCalls()).toBe(1)

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    await waitFor(() => expect(popularCalls()).toBe(2))
  })

  it.each([0, 1, 4])('장르 결과가 %i건일 때 건수에 맞게 표시하고 다른 장르로 돌아갈 수 있다', async (count) => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/api/performances/popular/genres')) {
        return Promise.resolve(json({ items: [{ genre: '뮤지컬', performanceCount: 4 }, { genre: '콘서트', performanceCount: 8 }] }))
      }
      const genre = new URL(url, 'http://localhost').searchParams.get('genre')
      const resultCount = genre === '뮤지컬' ? count : 5
      return Promise.resolve(json({ items: Array.from({ length: resultCount }, (_, i) => i + 1).map(item), windowHours: 24 }))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<MemoryRouter><PopularShelfSection /></MemoryRouter>)
    await screen.findByRole('list', { name: '조회수 순 공연 목록' })

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: '뮤지컬' }))

    if (count === 0) {
      expect(await screen.findByText('해당 카테고리의 인기 공연이 없어요.')).toBeInTheDocument()
      expect(screen.queryByRole('list', { name: '조회수 순 공연 목록' })).not.toBeInTheDocument()
    } else {
      await waitFor(() => expect(screen.getAllByRole('link', { name: /공연 \d/ })).toHaveLength(count))
      expect(screen.queryByText('해당 카테고리의 인기 공연이 없어요.')).not.toBeInTheDocument()
    }
    expect(screen.getByRole('heading', { name: '인기 순위' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: '장르' })).toBeInTheDocument()
    const concertTab = screen.getByRole('button', { name: '콘서트' })
    expect(concertTab).toBeInTheDocument()

    await user.click(concertTab)
    expect(await screen.findByRole('list', { name: '조회수 순 공연 목록' })).toBeInTheDocument()
    expect(screen.queryByText('해당 카테고리의 인기 공연이 없어요.')).not.toBeInTheDocument()
  })

  it('장르 칩을 누르면 그 장르로 다시 부른다', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/api/performances/popular/genres')) {
        return Promise.resolve(json({ items: [{ genre: '뮤지컬', performanceCount: 12 }, { genre: '콘서트', performanceCount: 8 }] }))
      }
      return Promise.resolve(json({ items: [1, 2, 3, 4, 5].map(item), windowHours: 24 }))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<MemoryRouter><PopularShelfSection /></MemoryRouter>)
    await screen.findByRole('heading', { name: '인기 순위' })

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /뮤지컬/ }))

    await waitFor(() => {
      const lastPopularCall = fetchMock.mock.calls.filter((call) => isPopularCall(call[0] as string)).at(-1)
      expect(new URL(lastPopularCall![0] as string, 'http://localhost').searchParams.get('genre')).toBe('뮤지컬')
    })
  })

  it('고른 장르를 홈 URL의 ?genre=에 남기고 다른 쿼리는 건드리지 않는다', async () => {
    stubFetch(() => json({ items: [1, 2, 3, 4, 5].map(item), windowHours: 24 }))
    const router = createMemoryRouter([
      { path: '/', element: <PopularShelfSection /> },
      { path: '/performances/:performanceId', element: <p>공연 상세</p> },
    ], { initialEntries: ['/?lastcall=today'] })
    render(<RouterProvider router={router} />)
    await screen.findByRole('list', { name: '조회수 순 공연 목록' })

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: '뮤지컬' }))
    const params = new URLSearchParams(router.state.location.search)
    expect(params.get('genre')).toBe('뮤지컬')
    expect(params.get('lastcall')).toBe('today')
    expect(router.state.historyAction).toBe('REPLACE')

    await router.navigate('/performances/1')
    await screen.findByText('공연 상세')
    await router.navigate(-1)
    expect(await screen.findByRole('button', { name: '뮤지컬' })).toHaveAttribute('aria-pressed', 'true')
  })
})
