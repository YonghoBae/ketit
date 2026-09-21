import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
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
    viewCount: 10,
    listingCount: 3,
    dutchListingCount: 0,
    lowestNormalPrice: 38000,
    lowestUnitPrice: 36689,
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status })
}

/** genre 목록·popular 두 엔드포인트를 URL로 갈라 응답한다. */
function stubFetch(popular: () => Response) {
  const fetchMock = vi.fn((url: string) => {
    if (url.includes('/api/performances/genres')) {
      return Promise.resolve(json({ items: [{ genre: '뮤지컬', performanceCount: 12 }] }))
    }
    return Promise.resolve(popular())
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

describe('PopularShelfSection', () => {
  it('5건 미만이면 선반은 그리지 않지만 장르 칩은 남는다', async () => {
    // C1: 상태 분기가 제목·탭보다 위에 있으면 그것들까지 같이 사라져 다른 장르로 돌아갈
    // 길이 없어진다. 사라지는 건 트랙 자리뿐이어야 한다.
    stubFetch(() => json({ items: [1, 2, 3, 4].map(item), windowHours: 24 }))
    render(<MemoryRouter><PopularShelfSection /></MemoryRouter>)

    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
    expect(screen.queryByRole('list', { name: '조회수 순 공연 목록' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '인기 순위' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: '장르' })).toBeInTheDocument()
  })

  it('5건 이상이면 선반과 순위 번호를 그린다', async () => {
    stubFetch(() => json({ items: [1, 2, 3, 4, 5].map(item), windowHours: 24 }))
    render(<MemoryRouter><PopularShelfSection /></MemoryRouter>)

    expect(await screen.findByRole('heading', { name: '인기 순위' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /공연 \d/ })).toHaveLength(5)
    // 순위 번호 1~5가 각 카드 위에 겹쳐 그려진다.
    expect(screen.getByText('1')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()
  })

  it('실패하면 다른 데이터로 갈아타지 않고 오류와 다시 시도를 보여준다', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/api/performances/genres')) return Promise.resolve(json({ items: [] }))
      return Promise.resolve(json({ code: 'INTERNAL_ERROR', message: '실패' }, 500))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<MemoryRouter><PopularShelfSection /></MemoryRouter>)

    expect(await screen.findByText('인기 순위를 불러오지 못했어요.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: '조회수 순 공연 목록' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '인기 순위' })).toBeInTheDocument()

    const popularCalls = () => fetchMock.mock.calls.filter((call) => (call[0] as string).includes('/api/performances/popular')).length
    expect(popularCalls()).toBe(1)

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    await waitFor(() => expect(popularCalls()).toBe(2))
  })

  it('5건 미만인 장르를 골라도 칩 줄은 남아 다른 장르로 돌아갈 수 있다', async () => {
    // 뮤지컬은 5건 미만(4건)이라 선반이 통째로 사라진다 — 그래도 칩까지 같이 사라지면
    // 전체나 다른 장르로 되돌아갈 길이 없다(S15P21B105-200 최종 리뷰 C1).
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/api/performances/genres')) {
        return Promise.resolve(json({ items: [{ genre: '뮤지컬', performanceCount: 4 }, { genre: '콘서트', performanceCount: 8 }] }))
      }
      const genre = new URL(url, 'http://localhost').searchParams.get('genre')
      const count = genre === '뮤지컬' ? 4 : 5
      return Promise.resolve(json({ items: Array.from({ length: count }, (_, i) => i + 1).map(item), windowHours: 24 }))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<MemoryRouter><PopularShelfSection /></MemoryRouter>)
    await screen.findByRole('list', { name: '조회수 순 공연 목록' })

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: '뮤지컬' }))

    // 트랙은 사라지지만 제목과 탭은 그대로 있고, 다른 장르는 여전히 누를 수 있다.
    await waitFor(() => expect(screen.queryByRole('list', { name: '조회수 순 공연 목록' })).not.toBeInTheDocument())
    expect(screen.getByRole('heading', { name: '인기 순위' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: '장르' })).toBeInTheDocument()
    const concertTab = screen.getByRole('button', { name: '콘서트' })
    expect(concertTab).toBeInTheDocument()

    await user.click(concertTab)
    expect(await screen.findByRole('list', { name: '조회수 순 공연 목록' })).toBeInTheDocument()
  })

  it('장르 칩을 누르면 그 장르로 다시 부른다', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/api/performances/genres')) {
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
      const lastPopularCall = fetchMock.mock.calls.filter((call) => (call[0] as string).includes('/api/performances/popular')).at(-1)
      expect(new URL(lastPopularCall![0] as string, 'http://localhost').searchParams.get('genre')).toBe('뮤지컬')
    })
  })
})
