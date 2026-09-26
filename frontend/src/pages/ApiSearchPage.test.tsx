import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ApiSearchPage from './ApiSearchPage'

// 테스트 모드의 기본 인증 문맥은 목업 토큰을 들고 있다. 손님 상태를 재현하려면 직접 비운다.
const auth = vi.hoisted(() => ({ token: 'mock-token' as string | null }))
vi.mock('../auth/AuthProvider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../auth/AuthProvider')>()),
  useAuth: () => ({ token: auth.token, user: null, loading: false }),
}))

const listing = {
  listingId: 31, performanceId: 7, sessionId: 9, sessionStartsAt: '2026-09-20T19:30:00+09:00',
  type: 'NORMAL', seatType: 'RESERVED', seatGrade: 'VIP', floor: 1, zone: null, rowNo: 'A',
  quantity: 2, sellerAttestedAdjacent: true, delivery: ['PIN'], faceValue: 150000,
  negotiable: false, status: 'AVAILABLE', version: 1, createdAt: '2026-09-01T00:00:00+09:00',
  performanceTitle: '아이유 콘서트', venueName: 'KETIT 홀', unitPrice: 120000,
}

const performance = {
  id: 7, title: '아이유 콘서트', genre: '대중음악', venueName: 'KETIT 홀', posterUrl: null,
  startsOn: '2026-09-20', endsOn: '2026-09-21', seatScale: 1000, seatGradeParsed: true,
  seatGradePrices: { VIP: 150000 }, sessionCount: 1,
}

const filterOptions = {
  totalCount: 312,
  options: {
    dates: [{ value: '2026-09-20', label: '9월 20일 (일)', count: 87 }],
    timeSlots: [{ value: 'EVENING', label: '저녁 공연', count: 120 }],
    seatGrades: [{ seatType: 'RESERVED', value: 'VIP', label: 'VIP', count: 40 }],
    floors: [{ value: 1, label: '1층 (1F)', count: 50 }],
    zones: [], quantities: [{ value: 2, label: '2매', count: 210 }],
    deliveryMethods: [{ value: 'PIN', label: 'PIN', count: 200 }],
    genres: [
      { value: '연극', label: '연극', count: 149 },
      { value: '대중음악', label: '대중음악', count: 112 },
    ],
  },
  clearedSelections: [], appliedFilters: {},
}

/** 요청 URL만 모은다. 조건이 실제로 쿼리로 나가는지가 이 화면의 계약이다. */
function stubApi() {
  const urls: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    urls.push(url)
    if (url.includes('/api/search/filter-options')) return new Response(JSON.stringify(filterOptions), { status: 200 })
    if (url.includes('/api/search/listings')) {
      return new Response(JSON.stringify({ items: [listing], nextCursor: null, hasNext: false, clearedSelections: [] }), { status: 200 })
    }
    if (url.includes('/api/performances/7')) return new Response(JSON.stringify(performance), { status: 200 })
    return new Response(null, { status: 404 })
  }))
  return urls
}

afterEach(() => {
  vi.unstubAllGlobals()
  auth.token = 'mock-token'
})

/** 화면이 지금 URL에 무엇을 적었는지 본다. 필터는 URL이 정본이다(MOBILE_UI.md). */
function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{location.search}</output>
}

/** 필터 시트의 적용 버튼. 건수를 알면 `N건 보기`, 모르면 `적용`이다. */
const APPLY = /^(적용|[\d,]+건 보기)$/

const searchOf = () => new URLSearchParams(screen.getByTestId('location').textContent ?? '')


describe('ApiSearchPage', () => {
  // 검색과 필터 옵션은 공개 읽기다(docs/api/search-api.md §3). 홈 검색창을 누른 손님이
  // 로그인 화면으로 튕기던 것을 막는다.
  it('로그인하지 않아도 검색하고 필터 옵션을 받는다 — 토큰 없이 부른다', async () => {
    auth.token = null
    const urls = stubApi()
    const fetchMock = vi.mocked(fetch)
    render(
      <MemoryRouter initialEntries={['/search?q=아이유']}>
        <Routes>
          <Route path="/search" element={<ApiSearchPage />} />
          <Route path="/login" element={<p>로그인 화면</p>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByText('아이유 콘서트')).toBeInTheDocument()
    expect(screen.queryByText('로그인 화면')).not.toBeInTheDocument()
    expect(await screen.findByRole('group', { name: '장르' })).toBeInTheDocument()
    expect(urls.some((url) => url.includes('/api/search/listings'))).toBe(true)
    expect(urls.some((url) => url.includes('/api/search/filter-options'))).toBe(true)
    const searchCalls = fetchMock.mock.calls.filter(([input]) => String(input).includes('/api/search/'))
    searchCalls.forEach(([, init]) => expect(new Headers(init?.headers).has('Authorization')).toBe(false))
  })

  // 검색을 챗봇으로 바꾸지 않았다는 것을 이 단언이 지킨다. 검색 화면에는 검색창과 필터가
  // 있고, 챗봇은 링크로 따로 들어간다.
  it('검색이 실패하면 다시 시도할 수 있다 — 화면을 떠났다 오지 않아도 된다', async () => {
    let failing = true
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/api/search/filter-options')) {
        return new Response(JSON.stringify(filterOptions), { status: 200 })
      }
      if (url.includes('/api/search/listings')) {
        if (failing) return new Response(null, { status: 503 })
        return new Response(JSON.stringify({ items: [listing], nextCursor: null, hasNext: false, clearedSelections: [] }), { status: 200 })
      }
      if (url.includes('/api/performances/7')) return new Response(JSON.stringify(performance), { status: 200 })
      return new Response(null, { status: 404 })
    }))

    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ApiSearchPage /></MemoryRouter>)
    const retry = await screen.findByRole('button', { name: '다시 시도' })

    failing = false
    await userEvent.click(retry)
    await waitFor(() => expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument())
    expect(await screen.findByText('아이유 콘서트')).toBeInTheDocument()
  })

  it('검색창과 필터를 두고, 챗봇은 검색어를 들고 넘어가는 링크로 둔다', async () => {
    stubApi()
    render(<MemoryRouter initialEntries={['/search?q=아이유 콘서트']}><ApiSearchPage /></MemoryRouter>)

    expect(screen.getByLabelText('티켓 검색')).toHaveValue('아이유 콘서트')
    expect(screen.getByRole('link', { name: /문장으로 물어보기/ }))
      .toHaveAttribute('href', `/search/chat?q=${encodeURIComponent('아이유 콘서트')}`)
    expect(await screen.findByRole('button', { name: /필터/ })).toBeInTheDocument()
  })

  it('문장 해석을 요청하지 않는다 — 그 일은 챗봇 화면이 한다', async () => {
    const urls = stubApi()
    render(<MemoryRouter initialEntries={['/search?q=이번 주말 볼만한 뮤지컬']}><ApiSearchPage /></MemoryRouter>)

    await screen.findByText('아이유 콘서트')
    expect(urls.some((url) => url.includes('/api/search/chat'))).toBe(false)
    expect(urls.some((url) => url.includes('keyword=') && url.includes('/api/search/listings'))).toBe(true)
  })

  it('장르를 적재된 값과 건수로 그리고, 고르면 조건으로 실어 보낸다', async () => {
    const urls = stubApi()
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ApiSearchPage /></MemoryRouter>)

    const genres = await screen.findByRole('group', { name: '장르' })
    // 하드코딩한 `전체·콘서트·뮤지컬`이 아니라 서버가 준 값이다.
    expect(within(genres).getByRole('button', { name: /연극/ })).toBeInTheDocument()
    expect(within(genres).getByText('149')).toBeInTheDocument()

    await user.click(within(genres).getByRole('button', { name: /연극/ }))
    await waitFor(() => expect(urls.some((url) =>
      url.includes('/api/search/listings') && url.includes(`genres=${encodeURIComponent('연극')}`))).toBe(true))
  })

  it('필터에서 고른 조건이 칩으로 남고 눌러서 뺄 수 있다', async () => {
    stubApi()
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ApiSearchPage /></MemoryRouter>)

    await user.click(await screen.findByRole('button', { name: /필터/ }))
    await user.click(await screen.findByRole('button', { name: /^2매/ }))
    await user.click(screen.getByRole('button', { name: APPLY }))

    const chip = await screen.findByRole('button', { name: '2매 조건 빼기' })
    await user.click(chip)
    expect(screen.queryByRole('button', { name: '2매 조건 빼기' })).not.toBeInTheDocument()
  })

  // 첫 프레임에 "매물이 없어요"가 번쩍이던 버그를 막는다. 아직 물어보지도 않았는데 없다고
  // 말하는 셈이었다. 불러오는 동안에는 나올 모양대로 자리를 잡아 둔다.
  // 412×915에서 구역·날짜 값이 많으면 적용 버튼이 본문 끝에 있어 끝까지 내려야 눌렀다.
  it('필터 시트의 초기화·적용은 스크롤 칸 밖 바닥에 있고, 적용에 초안의 건수를 붙인다', async () => {
    let release = () => {}
    const gate = new Promise<void>((resolve) => { release = resolve })
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      urls.push(url)
      if (url.includes('/api/search/filter-options')) {
        // 초안(2매)으로 센 건수는 붙잡아 두었다가 푼다 — 그 사이 버튼에서 숫자가 빠져야 한다.
        if (url.includes('quantity=2')) {
          await gate
          return new Response(JSON.stringify({ ...filterOptions, totalCount: 1210 }), { status: 200 })
        }
        return new Response(JSON.stringify(filterOptions), { status: 200 })
      }
      if (url.includes('/api/search/listings')) {
        return new Response(JSON.stringify({ items: [listing], nextCursor: null, hasNext: false, clearedSelections: [] }), { status: 200 })
      }
      if (url.includes('/api/performances/7')) return new Response(JSON.stringify(performance), { status: 200 })
      return new Response(null, { status: 404 })
    }))
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ApiSearchPage /><LocationProbe /></MemoryRouter>)

    await screen.findByText('아이유 콘서트')
    await user.click(screen.getByRole('button', { name: /필터/ }))
    const sheet = await screen.findByRole('dialog', { name: '필터' })
    // 열 때의 조건이면 화면이 이미 받은 건수를 쓴다.
    const apply = await within(sheet).findByRole('button', { name: '312건 보기' })
    const reset = within(sheet).getByRole('button', { name: '초기화' })
    const scroller = within(sheet).getByRole('button', { name: /^2매/ }).closest('.overflow-y-auto')
    expect(scroller).not.toBeNull()
    expect(scroller).toHaveClass('overscroll-contain')
    expect(scroller!.contains(apply)).toBe(false)
    expect(scroller!.contains(reset)).toBe(false)
    expect(apply.parentElement?.parentElement?.className).toContain('safe-area-inset-bottom')

    await user.click(within(sheet).getByRole('button', { name: /^2매/ }))
    expect(within(sheet).getByRole('button', { name: '적용' })).toBeInTheDocument()
    expect(urls.some((url) => url.includes('/api/search/filter-options') && url.includes('quantity=2')
      && url.includes(`keyword=${encodeURIComponent('아이유')}`))).toBe(true)

    release()
    await user.click(await within(sheet).findByRole('button', { name: '1,210건 보기' }))
    await waitFor(() => expect(searchOf().get('quantity')).toBe('2'))
  })

  it('불러오는 동안 빈 상태가 아니라 뼈대를 보여준다', async () => {
    // 끝나지 않는 응답으로 로딩 상태를 붙잡는다.
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ApiSearchPage /></MemoryRouter>)

    expect(await screen.findByText('매물을 불러오는 중이에요.')).toBeInTheDocument()
    expect(screen.queryByText(/조건에 맞는 매물이 없어요/)).not.toBeInTheDocument()
    expect(document.querySelectorAll('.skeleton').length).toBeGreaterThan(0)
  })

  // 40건 너머를 볼 방법이 없었다. 머리글은 전체 건수를 말하는데 목록은 첫 페이지에서 끝났다.
  it('더 보기로 같은 조건의 다음 페이지를 이어 받고, 끝까지 받으면 버튼을 뗀다', async () => {
    const second = { ...listing, listingId: 32, rowNo: 'B', unitPrice: 130000 }
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      urls.push(url)
      if (url.includes('/api/search/filter-options')) return new Response(JSON.stringify(filterOptions), { status: 200 })
      if (url.includes('/api/search/listings')) {
        const page = url.includes('cursor=c1')
          ? { items: [second], nextCursor: null, hasNext: false, clearedSelections: [] }
          : { items: [listing], nextCursor: 'c1', hasNext: true, clearedSelections: [] }
        return new Response(JSON.stringify(page), { status: 200 })
      }
      if (url.includes('/api/performances/7')) return new Response(JSON.stringify(performance), { status: 200 })
      return new Response(null, { status: 404 })
    }))
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ApiSearchPage /></MemoryRouter>)

    await user.click(await screen.findByRole('button', { name: '더 보기' }))
    await waitFor(() => expect(screen.getAllByText('아이유 콘서트')).toHaveLength(2))
    const next = urls.find((url) => url.includes('/api/search/listings') && url.includes('cursor=c1'))
    expect(next).toContain(`keyword=${encodeURIComponent('아이유')}`)
    expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
  })

  it('다음 페이지가 실패하면 받은 카드는 두고 그 자리에서 다시 시도한다', async () => {
    let failing = true
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/api/search/filter-options')) return new Response(JSON.stringify(filterOptions), { status: 200 })
      if (url.includes('/api/search/listings')) {
        if (!url.includes('cursor=c1')) {
          return new Response(JSON.stringify({ items: [listing], nextCursor: 'c1', hasNext: true, clearedSelections: [] }), { status: 200 })
        }
        if (failing) return new Response(null, { status: 503 })
        return new Response(JSON.stringify({ items: [{ ...listing, listingId: 32 }], nextCursor: null, hasNext: false, clearedSelections: [] }), { status: 200 })
      }
      if (url.includes('/api/performances/7')) return new Response(JSON.stringify(performance), { status: 200 })
      return new Response(null, { status: 404 })
    }))
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ApiSearchPage /></MemoryRouter>)

    await user.click(await screen.findByRole('button', { name: '더 보기' }))
    expect(await screen.findByText('다음 매물을 불러오지 못했어요.')).toBeInTheDocument()
    expect(screen.getByText('아이유 콘서트')).toBeInTheDocument()

    failing = false
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    await waitFor(() => expect(screen.getAllByText('아이유 콘서트')).toHaveLength(2))
    expect(screen.queryByText('다음 매물을 불러오지 못했어요.')).not.toBeInTheDocument()
  })

  it('건수는 천 단위로 끊어 적고, 불러오는 동안에는 숫자를 내지 않는다', async () => {
    let release = () => {}
    const gate = new Promise<void>((resolve) => { release = resolve })
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/api/search/filter-options')) {
        return new Response(JSON.stringify({ ...filterOptions, totalCount: 1234 }), { status: 200 })
      }
      if (url.includes('/api/search/listings')) {
        await gate
        return new Response(JSON.stringify({ items: [listing], nextCursor: 'c1', hasNext: true, clearedSelections: [] }), { status: 200 })
      }
      if (url.includes('/api/performances/7')) return new Response(JSON.stringify(performance), { status: 200 })
      return new Response(null, { status: 404 })
    }))
    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ApiSearchPage /></MemoryRouter>)

    const heading = await screen.findByRole('heading', { level: 2 })
    await screen.findByRole('group', { name: '장르' })
    expect(heading).not.toHaveTextContent('건')

    release()
    await waitFor(() => expect(heading).toHaveTextContent('1,234건'))
  })

  // 옵션 조회가 실패하면 건수가 초깃값 0으로 남아 카드가 보이는데도 "0건"이었다.
  it('건수 조회가 실패해도 0건이라고 적지 않는다 — 끝까지 받았으면 받은 개수를 적는다', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/api/search/filter-options')) return new Response(null, { status: 503 })
      if (url.includes('/api/search/listings')) {
        return new Response(JSON.stringify({ items: [listing], nextCursor: null, hasNext: false, clearedSelections: [] }), { status: 200 })
      }
      if (url.includes('/api/performances/7')) return new Response(JSON.stringify(performance), { status: 200 })
      return new Response(null, { status: 404 })
    }))
    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ApiSearchPage /></MemoryRouter>)

    await screen.findByText('아이유 콘서트')
    const heading = screen.getByRole('heading', { level: 2 })
    await waitFor(() => expect(heading).toHaveTextContent('1건'))
    expect(heading).not.toHaveTextContent('0건')
  })

  it('검색 전에는 추천 탐색만 보이고 검색 API를 호출하지 않는다', () => {
    const urls = stubApi()
    render(<MemoryRouter initialEntries={['/search']}><ApiSearchPage /></MemoryRouter>)

    expect(screen.getByRole('heading', { name: '많이 본 공연' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /필터/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '장르' })).not.toBeInTheDocument()
    expect(screen.queryByText(/낮은가격순/)).not.toBeInTheDocument()
    expect(urls.some((url) => url.includes('/api/search/'))).toBe(false)
  })

  it('200자를 넘는 검색어는 요청하지 않고 입력 오류를 안내한다', () => {
    const urls = stubApi()
    render(<MemoryRouter initialEntries={[`/search?q=${'가'.repeat(201)}`]}><ApiSearchPage /></MemoryRouter>)

    expect(screen.getByRole('alert')).toHaveTextContent('검색어는 200자 이하로 입력해주세요.')
    expect(urls.some((url) => url.includes('/api/search/listings'))).toBe(false)
  })
  // 결과를 눌렀다 뒤로 오면 화면이 새로 그려진다. 조건이 상태에만 있으면 그때 전부 풀렸다.
  it('고른 장르와 필터를 URL에 적는다 — 검색어는 그대로 남는다', async () => {
    stubApi()
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ApiSearchPage /><LocationProbe /></MemoryRouter>)

    const genres = await screen.findByRole('group', { name: '장르' })
    await user.click(within(genres).getByRole('button', { name: /연극/ }))
    await user.click(screen.getByRole('button', { name: /필터/ }))
    await user.click(await screen.findByRole('button', { name: /^2매/ }))
    await user.click(screen.getByRole('button', { name: APPLY }))

    await waitFor(() => expect(searchOf().get('quantity')).toBe('2'))
    expect(searchOf().getAll('genres')).toEqual(['연극'])
    expect(searchOf().get('q')).toBe('아이유')

    await user.click(await screen.findByRole('button', { name: '2매 조건 빼기' }))
    await waitFor(() => expect(searchOf().has('quantity')).toBe(false))
    expect(searchOf().getAll('genres')).toEqual(['연극'])
  })

  it('URL로 들어오면 조건을 되살려 검색하고, 알 수 없거나 틀린 값은 버린다', async () => {
    const urls = stubApi()
    render(
      <MemoryRouter initialEntries={['/search?q=아이유&genres=연극&quantity=2&floors=abc&time=NIGHT&unknown=1']}>
        <ApiSearchPage />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('button', { name: '2매 조건 빼기' })).toBeInTheDocument()
    const genres = await screen.findByRole('group', { name: '장르' })
    expect(within(genres).getByRole('button', { name: /연극/ })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(urls.some((url) => url.includes('/api/search/listings')
      && url.includes('quantity=2') && url.includes(`genres=${encodeURIComponent('연극')}`))).toBe(true))
    const listings = urls.filter((url) => url.includes('/api/search/listings'))
    expect(listings.some((url) => /floors=|time=|unknown=/.test(url))).toBe(false)
  })

  it('검색어를 바꿔도 걸어 둔 조건은 URL에 남는다', async () => {
    stubApi()
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/search?q=아이유&quantity=2']}><ApiSearchPage /><LocationProbe /></MemoryRouter>)

    const input = screen.getByLabelText('티켓 검색')
    await user.clear(input)
    await user.type(input, '뮤지컬{Enter}')

    await waitFor(() => expect(searchOf().get('q')).toBe('뮤지컬'))
    expect(searchOf().get('quantity')).toBe('2')
  })

  // 상세에서 돌아오거나 `?q=` 링크로 들어올 때마다 키보드가 올라와 결과를 가렸다.
  it('검색어가 있으면 검색창에 포커스를 주지 않는다', () => {
    stubApi()
    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ApiSearchPage /></MemoryRouter>)
    expect(screen.getByLabelText('티켓 검색')).not.toHaveFocus()
  })

  it('검색어가 없으면 바로 입력할 수 있게 검색창에 포커스를 준다', () => {
    stubApi()
    render(<MemoryRouter initialEntries={['/search']}><ApiSearchPage /></MemoryRouter>)
    expect(screen.getByLabelText('티켓 검색')).toHaveFocus()
  })
})
