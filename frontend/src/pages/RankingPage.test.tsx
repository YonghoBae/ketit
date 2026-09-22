import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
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

/** 장르 둘 다 5건 이상을 준다. */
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
  it('장르마다 한 구획씩 쌓는다', async () => {
    stubFetchWithRankedGenres()
    renderAt('/ranking')

    expect(await screen.findByRole('heading', { name: '뮤지컬' })).toBeInTheDocument()
    // 서버가 준 장르는 `대중음악`인데 제목은 `콘서트`다 — 화면에 적는 이름만 바꾼다
    // (`genreLabel`). 그 매핑이 빠지면 여기서 깨진다.
    expect(await screen.findByRole('heading', { name: '콘서트' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '대중음악' })).toBeNull()
  })

  it('가로 트랙이 아니라 격자로 쌓는다', async () => {
    stubFetchWithRankedGenres()
    renderAt('/ranking')

    await screen.findByRole('heading', { name: '뮤지컬' })
    // 전체보기 화면을 다시 `Carousel`로 감싸면 홈에서 옆으로 넘겨 보던 줄이 장르 수만큼
    // 쌓일 뿐이고, 장르당 한두 건인 지금은 1200px 본문에 160px 카드 한 장만 남는다.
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

  it('모든 장르에 공연이 없으면 빈 화면 대신 안내를 보여준다', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/api/performances/popular/genres')) {
        return Promise.resolve(json({ items: [{ genre: '뮤지컬', performanceCount: 12 }] }))
      }
      return Promise.resolve(json({ items: [], windowHours: 24 }))
    })
    vi.stubGlobal('fetch', fetchMock)

    renderAt('/ranking')

    expect(await screen.findByText('아직 순위에 오를 만큼 조회된 공연이 없어요')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '뮤지컬' })).not.toBeInTheDocument()
  })

  it('모든 장르 요청이 실패하면 안내로 뭉개지 않고 각 선반의 오류·다시 시도를 보여준다', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/api/performances/popular/genres')) {
        return Promise.resolve(json({
          items: [{ genre: '뮤지컬', performanceCount: 12 }, { genre: '대중음악', performanceCount: 9 }],
        }))
      }
      // 배포 백엔드가 아직 genre 파라미터를 안 받는 상황과 같은 모양 — 5건 미만이 아니라
      // 요청 자체가 거부된다.
      return Promise.resolve(json({ code: 'BAD_REQUEST', message: '지원하지 않는 파라미터' }, 400))
    })
    vi.stubGlobal('fetch', fetchMock)

    renderAt('/ranking')

    // 두 장르 다 실패했으니 다시 시도 버튼이 장르 수만큼 보여야 한다. 안내가 대신
    // 뜨면(이 단언이 실패로 바뀌는 회귀) 여기서 걸린다.
    expect(await screen.findAllByRole('button', { name: '다시 시도' })).toHaveLength(2)
    expect(screen.queryByText('아직 순위에 오를 만큼 조회된 공연이 없어요')).not.toBeInTheDocument()
  })
})
