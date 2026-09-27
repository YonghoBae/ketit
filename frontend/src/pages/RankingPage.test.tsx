import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, RouterProvider, Routes, createMemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AppShell from '../AppShell/AppShell'
import RankingPage from './RankingPage'

function item(performanceId: number, genre: string) {
  return {
    performanceId,
    title: `공연 ${performanceId}`,
    genre,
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
 * 순위 조회만 센다. 장르 목록은 `/api/performances/popular/genres`라 같은 접두사를 갖는다.
 */
const isPopularCall = (url: string) =>
  url.includes('/api/performances/popular') && !url.includes('/api/performances/popular/genres')

/** 장르 목록 둘, 순위는 요청한 장르로 5건. */
function stubFetchWithRankedGenres() {
  const fetchMock = vi.fn((url: string) => {
    if (url.includes('/api/performances/popular/genres')) {
      return Promise.resolve(json({
        items: [{ genre: '뮤지컬', performanceCount: 12 }, { genre: '대중음악', performanceCount: 9 }],
      }))
    }
    const genre = new URL(url, 'http://localhost').searchParams.get('genre') ?? ''
    return Promise.resolve(json({ items: [1, 2, 3, 4, 5].map((n) => item(n, genre)), windowHours: 24 }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/ranking" element={<RankingPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('RankingPage', () => {
  it('번호가 이어지는 한 줄 목록이다 — 장르마다 1위가 생기지 않는다', async () => {
    stubFetchWithRankedGenres()
    renderAt('/ranking')

    // 예전에는 장르마다 선반을 쌓아 1위가 장르 수만큼 있었다. 화면 제목은 `인기 순위`인데
    // 전체에서 무엇이 1위인지 알 수 없었고, 홈 선반(전체 1~N)보다 정보가 줄었다.
    expect(await screen.findByRole('list', { name: '조회수 순 공연 목록' })).toBeInTheDocument()
    expect(screen.getAllByLabelText(/\d+위/).map((node) => node.textContent)).toEqual(['1', '2', '3', '4', '5'])
    expect(screen.getAllByLabelText('1위')).toHaveLength(1)
    // 장르 제목(26px)을 장르 수만큼 쌓지 않는다 — 백바 제목보다 커 보이던 자리다.
    expect(screen.queryByRole('heading', { name: '뮤지컬' })).toBeNull()
    expect(screen.getByRole('button', { name: '전체' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('순위를 한 번만 부른다 — 장르 수만큼 부르지 않는다', async () => {
    const fetchMock = stubFetchWithRankedGenres()
    renderAt('/ranking')

    await screen.findByRole('list', { name: '조회수 순 공연 목록' })
    expect(fetchMock.mock.calls.filter((call) => isPopularCall(call[0] as string))).toHaveLength(1)
  })

  it('장르 탭을 누르면 그 장르로 다시 부르고 번호는 다시 1부터다', async () => {
    const fetchMock = stubFetchWithRankedGenres()
    renderAt('/ranking')
    await screen.findByRole('list', { name: '조회수 순 공연 목록' })

    const user = userEvent.setup()
    // 서버가 준 장르는 `대중음악`인데 탭에 적히는 이름은 `콘서트`다(`genreLabel`).
    await user.click(screen.getByRole('button', { name: '콘서트' }))

    await waitFor(() => {
      const last = fetchMock.mock.calls.filter((call) => isPopularCall(call[0] as string)).at(-1)
      expect(new URL(last![0] as string, 'http://localhost').searchParams.get('genre')).toBe('대중음악')
    })
    expect(screen.getAllByLabelText(/\d+위/).map((node) => node.textContent)).toEqual(['1', '2', '3', '4', '5'])

    await user.click(screen.getByRole('button', { name: '전체' }))
    await waitFor(() => {
      const last = fetchMock.mock.calls.filter((call) => isPopularCall(call[0] as string)).at(-1)
      expect(new URL(last![0] as string, 'http://localhost').searchParams.has('genre')).toBe(false)
    })
    expect(screen.getByRole('button', { name: '전체' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('가로 트랙이 아니다 — 캐러셀로 되돌아가지 않는다', async () => {
    stubFetchWithRankedGenres()
    renderAt('/ranking')

    await screen.findByRole('list', { name: '조회수 순 공연 목록' })
    // 전체보기를 다시 `Carousel`로 감싸면 홈에서 옆으로 넘겨 보던 줄과 같아진다.
    // 캐러셀 화살표가 그 회귀의 표식이다.
    expect(screen.queryByRole('button', { name: '다음 카드' })).toBeNull()
    expect(screen.queryByRole('button', { name: '이전 카드' })).toBeNull()
  })

  it('백바로 나갈 길이 있다', async () => {
    stubFetchWithRankedGenres()
    renderAt('/ranking')

    // chromeByRoute에 /ranking 줄이 없으면 defaultChrome을 받고 거기엔 백바가 없다 —
    // 이 단언은 그 표에 줄이 빠지면 반드시 실패한다.
    expect(await screen.findByRole('button', { name: /뒤로/ })).toBeInTheDocument()
  })

  it('순위가 비면 안내를 보여주되 탭은 남긴다', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/api/performances/popular/genres')) {
        return Promise.resolve(json({ items: [{ genre: '뮤지컬', performanceCount: 12 }] }))
      }
      return Promise.resolve(json({ items: [], windowHours: 24 }))
    })
    vi.stubGlobal('fetch', fetchMock)

    renderAt('/ranking')

    expect(await screen.findByText('아직 순위에 오를 만큼 조회된 공연이 없어요')).toBeInTheDocument()
    // 탭이 함께 사라지면 다른 장르로 돌아갈 길이 없다.
    expect(screen.getByRole('button', { name: '뮤지컬' })).toBeInTheDocument()
  })

  it('실패를 빈 것과 같이 취급하지 않는다 — 오류와 다시 시도를 보여준다', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/api/performances/popular/genres')) {
        return Promise.resolve(json({ items: [{ genre: '뮤지컬', performanceCount: 12 }] }))
      }
      return Promise.resolve(json({ code: 'BAD_REQUEST', message: '지원하지 않는 파라미터' }, 400))
    })
    vi.stubGlobal('fetch', fetchMock)

    renderAt('/ranking')

    // 서버가 고장났는데 "볼 게 없다"고 말하면 사용자가 다시 시도할 이유를 잃는다.
    expect(await screen.findByRole('button', { name: '다시 시도' })).toBeInTheDocument()
    expect(screen.queryByText('아직 순위에 오를 만큼 조회된 공연이 없어요')).not.toBeInTheDocument()
  })

  it('고른 장르가 URL에 남아 공연을 봤다 뒤로 와도 같은 장르다', async () => {
    const fetchMock = stubFetchWithRankedGenres()
    const router = createMemoryRouter([
      { path: '/ranking', element: <RankingPage /> },
      { path: '/performances/:performanceId', element: <p>공연 상세</p> },
    ], { initialEntries: ['/ranking'] })
    render(<RouterProvider router={router} />)
    await screen.findByRole('list', { name: '조회수 순 공연 목록' })

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: '뮤지컬' }))
    // 탭 전환은 replace다 — 장르마다 히스토리가 쌓이면 뒤로가기가 화면을 떠나지 않는다.
    expect(router.state.location.search).toBe(`?genre=${encodeURIComponent('뮤지컬')}`)
    expect(router.state.historyAction).toBe('REPLACE')

    await router.navigate('/performances/1')
    await screen.findByText('공연 상세')
    await router.navigate(-1)

    // useState였을 때는 여기서 `전체`로 돌아가 스크롤이 다른 목록 위로 복원됐다.
    expect(await screen.findByRole('button', { name: '뮤지컬' })).toHaveAttribute('aria-pressed', 'true')
    const last = fetchMock.mock.calls.filter((call) => isPopularCall(call[0] as string)).at(-1)
    expect(new URL(last![0] as string, 'http://localhost').searchParams.get('genre')).toBe('뮤지컬')

    await user.click(screen.getByRole('button', { name: '전체' }))
    expect(router.state.location.search).toBe('')
  })

  it('목록에 없는 장르가 URL에 오면 전체로 읽는다', async () => {
    const fetchMock = stubFetchWithRankedGenres()
    renderAt('/ranking?genre=없는장르')

    await waitFor(() => expect(screen.getByRole('button', { name: '전체' })).toHaveAttribute('aria-pressed', 'true'))
    await waitFor(() => {
      const last = fetchMock.mock.calls.filter((call) => isPopularCall(call[0] as string)).at(-1)
      expect(new URL(last![0] as string, 'http://localhost').searchParams.has('genre')).toBe(false)
    })
  })
})
