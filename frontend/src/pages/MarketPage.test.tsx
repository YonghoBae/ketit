import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StoreProvider } from '../data/store'
import MarketPage from './MarketPage'

// `USE_REAL_API`는 실제 모듈에서 `import.meta.env.MODE === 'test'`로 항상 false다.
// 네 구획 중 둘(인기 순위·방금 올라온 매물)은 그 값이 true일 때만 조립된다는 것 자체가
// 이 테스트의 대상이라, 값을 뒤집을 수 있게 모듈을 감싼다. 게터로 두는 이유는 `import { x }`가
// 라이브 바인딩이라 매 렌더 호출마다 지금 값을 다시 읽어야 하기 때문이다 — 스냅샷으로 한 번만
// 박아두면 테스트 사이에 값을 바꿀 수 없다.
const realApi = vi.hoisted(() => ({ value: false }))
vi.mock('../config/runtime', () => ({
  get USE_REAL_API() { return realApi.value },
  get USE_MOCK_API() { return !realApi.value },
}))

// 임박 공연 배너는 이 작업의 대상이 아니다(과제 지침: "PopularHero / ApiLastcallHero /
// LastcallHero — 배너는 그대로 둔다"). 실제 API 모드 조립 테스트에서는 구획 자리만 확인하면
// 되므로 무거운 검색 로직(`useListingSearch`)을 다시 끌어오지 않고 표지만 세운다 — 그 로직은
// `PopularHero.test.tsx`가 이미 덮는다.
vi.mock('../features/market/ApiLastcallHero', () => ({
  default: () => <section aria-labelledby="hero-h"><h2 id="hero-h">임박 공연</h2></section>,
}))

function renderHome() {
  return render(
    <StoreProvider>
      <MemoryRouter>
        <MarketPage />
      </MemoryRouter>
    </StoreProvider>,
  )
}

afterEach(() => {
  realApi.value = false
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('MarketPage — 목업 모드(테스트 기본값)', () => {
  it('실제 API 전용 두 구획은 네트워크를 부르지 않는다', async () => {
    // 게이트가 없어지면 usePopularShelf·loadRecentListings가 이 스텁으로 실제 fetch를
    // 시도한다 — 그러면 이 스파이가 호출을 기록하고 아래 단언이 깨진다.
    const fetchSpy = vi.fn(() => Promise.reject(new Error('mock 모드에서 네트워크 호출은 없어야 한다')))
    vi.stubGlobal('fetch', fetchSpy)

    renderHome()
    // LastcallHero(목업)는 store 데이터로 동기 렌더된다 — 렌더 즉시 확인 가능.
    expect(screen.getByRole('heading', { name: '임박 공연' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '가격이 내려가는 티켓' })).toBeInTheDocument()

    expect(screen.queryByRole('heading', { name: '인기 순위' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '방금 올라온 매물' })).not.toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('임박 공연 배너는 store의 실제 티켓 데이터를 받는다', () => {
    renderHome()
    const hero = screen.getByRole('region', { name: '임박 공연' })
    expect(hero).toHaveTextContent('뮤지컬 지킬앤하이드')
  })

  it('가격이 내려가는 티켓 구획은 미리보기 데이터로 그려진다', async () => {
    renderHome()
    expect(await screen.findByText('미리보기 · 예시 데이터입니다.')).toBeInTheDocument()
  })
})

describe('MarketPage — 실제 API 모드', () => {
  const okJson = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
  const emptyGenres = () => okJson({ items: [] })
  const emptyPopular = () => okJson({ items: [], windowHours: 24 })
  const emptyDutch = () => okJson({ items: [], pricedAt: '2026-09-21T00:00:00Z' })
  const emptyRecent = () => okJson({ items: [], pricedAt: '2026-09-21T00:00:00Z' })
  // `PopularShelfSection`이 `useWishedIds`로 하트 상태를 물어본다 — 비로그인이라 빈 배열.
  const emptyWishedIds = () => okJson({ performanceIds: [] })

  /**
   * `client.ts`가 fetch에서 던진 값을 전부 삼켜 `NETWORK_ERROR`로 바꾼다 — 그래서 예상치
   * 못한 요청에 `throw`로 반응하면 테스트가 아니라 화면의 오류 문구만 조용히 바뀌고 어떤
   * 단언도 실패하지 않는다. 대신 그 URL을 기록해 두고, 각 테스트 끝에서
   * `expect(unexpected).toEqual([])`로 눈에 보이게 실패시킨다.
   */
  function stubFetch(handlers: Record<string, () => Response>) {
    const unexpected: string[] = []
    const fetchMock = vi.fn((url: string) => {
      const key = Object.keys(handlers).find((k) => url.includes(k))
      if (key) return Promise.resolve(handlers[key]())
      unexpected.push(url)
      return Promise.resolve(new Response(JSON.stringify({ code: 'NOT_STUBBED', message: url }), { status: 500 }))
    })
    vi.stubGlobal('fetch', fetchMock)
    return { fetchMock, unexpected }
  }

  function popularItem(id: number) {
    return {
      performanceId: id,
      title: `공연 ${id}`,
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

  it('인기 순위에 5건이 있으면 그 구획도 나머지 셋과 함께 그려진다', async () => {
    realApi.value = true
    const { unexpected } = stubFetch({
      '/api/performances/genres': emptyGenres,
      '/api/performances/wished-ids': emptyWishedIds,
      '/api/performances/popular': () => okJson({ items: [1, 2, 3, 4, 5].map(popularItem), windowHours: 24 }),
      '/api/home/dutch-listings': emptyDutch,
      '/api/home/recent-listings': emptyRecent,
    })

    renderHome()

    expect(screen.getByRole('heading', { name: '임박 공연' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: '인기 순위' })).toBeInTheDocument()
    // dutch·recent-listings는 이 스텁에서 둘 다 빈 목록을 주므로("빈 구획은 숨긴다" 규칙)
    // 구획 자체가 그려지지 않는다 — "게이트가 열려 있다"는 아래 테스트들이 항목 있는
    // 응답으로 따로 확인한다.
    expect(screen.queryByRole('heading', { name: '가격이 내려가는 티켓' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '방금 올라온 매물' })).not.toBeInTheDocument()
    expect(unexpected).toEqual([])
  })

  it('방금 올라온 매물은 항목이 있으면 실제 API 모드에서 그려진다', async () => {
    realApi.value = true
    const recentItem = {
      listingId: 1, performanceId: 301, performanceTitle: '방금 매물', posterUrl: null,
      sessionId: 401, sessionStartsAt: '2026-12-01T12:00:00Z', type: 'NORMAL', seatType: 'RESERVED',
      seatGrade: 'VIP', floor: 1, zone: null, rowNo: '2', quantity: 1, faceValue: 100000,
      currentUnitPrice: 80000, discountRate: 20, status: 'AVAILABLE', createdAt: '2026-09-21T11:56:00Z', dutch: null,
    }
    const { fetchMock, unexpected } = stubFetch({
      '/api/performances/genres': emptyGenres,
      '/api/performances/wished-ids': emptyWishedIds,
      '/api/performances/popular': emptyPopular,
      '/api/home/dutch-listings': emptyDutch,
      '/api/home/recent-listings': () => okJson({ items: [recentItem], pricedAt: '2026-09-21T12:00:00Z' }),
    })

    renderHome()

    expect(await screen.findByRole('heading', { name: '방금 올라온 매물' })).toBeInTheDocument()
    expect(screen.getByText('방금 매물')).toBeInTheDocument()
    // load가 (limit, signal)이 아니라 (signal, limit) 순서로 잘못 넘어가면 limit이
    // AbortSignal 객체가 되어 쿼리스트링이 깨진다 — 실제로 5가 넘어갔는지 확인한다.
    const call = fetchMock.mock.calls.find((c) => (c[0] as string).includes('/api/home/recent-listings'))
    // 6은 2행 가로 스크롤이 3열로 딱 떨어지는 수다(5면 마지막 열에 구멍이 난다).
    expect(new URL(call![0] as string, 'http://localhost').searchParams.get('limit')).toBe('6')
    expect(unexpected).toEqual([])
  })

  it('인기 순위가 실패해도 다른 구획은 자기 데이터로 그대로 보인다', async () => {
    realApi.value = true
    const dutchItem = {
      listingId: 93, performanceId: 501, performanceTitle: '자동인하 공연', posterUrl: null,
      sessionId: 601, sessionStartsAt: '2026-12-01T12:00:00Z', type: 'DUTCH', seatType: 'RESERVED',
      seatGrade: 'VIP', floor: 1, zone: null, rowNo: '2', quantity: 1, faceValue: 132000,
      currentUnitPrice: 80000, discountRate: 39, status: 'AVAILABLE',
      dutch: { floorPrice: 60000, nextUnitPrice: 70000, nextDropAt: '2026-09-21T12:05:00Z' },
    }
    const { unexpected } = stubFetch({
      '/api/performances/genres': emptyGenres,
      '/api/performances/wished-ids': emptyWishedIds,
      '/api/performances/popular': () => new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: '실패' }), { status: 500 }),
      '/api/home/dutch-listings': () => okJson({ items: [dutchItem], pricedAt: '2026-09-21T12:00:00Z' }),
      '/api/home/recent-listings': emptyRecent,
    })

    renderHome()

    expect(await screen.findByText('인기 순위를 불러오지 못했어요.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '임박 공연' })).toBeInTheDocument()
    // 헤딩이 있다는 것만으로는 그 구획이 정상인지 알 수 없다 — 이제 HomeDutchSection도 빈
    // 목록이면 구획째 숨으므로, 실제 항목이 있는 응답을 주고 그 항목이 그려졌는지와 오류
    // 화면에 빠지지 않았는지를 같이 확인해야 "다른 구획은 그대로 보인다"는 말이 성립한다.
    expect(await screen.findByText('자동인하 공연')).toBeInTheDocument()
    expect(screen.queryByText('티켓 가격을 불러오지 못했어요.')).not.toBeInTheDocument()
    expect(unexpected).toEqual([])
  })
})
