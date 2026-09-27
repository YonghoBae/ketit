import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ChatSearchPage from './ChatSearchPage'

// 목업 인증에는 회원이 없어 대화를 저장할 키가 없다. 저장·복원을 보려면 회원이 있어야 한다.
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ token: 'mock-token', user: { id: 1 }, loading: false }) }))

const listing = {
  listingId: 31, performanceId: 7, sessionId: 9, sessionStartsAt: '2026-09-20T19:30:00+09:00',
  type: 'NORMAL', seatType: 'RESERVED', seatGrade: 'VIP', floor: 1, zone: null, rowNo: 'A',
  quantity: 2, sellerAttestedAdjacent: true, delivery: ['PIN'], faceValue: 150000,
  negotiable: false, status: 'AVAILABLE', version: 1, createdAt: '2026-09-01T00:00:00+09:00',
  performanceTitle: '아이유 콘서트', venueName: 'KETIT 홀', unitPrice: 120000,
}

const performance = {
  id: 7, title: '아이유 콘서트', genre: '콘서트', venueName: 'KETIT 홀', posterUrl: null,
  startsOn: '2026-09-20', endsOn: '2026-09-21', seatScale: 1000, seatGradeParsed: true,
  seatGradePrices: { VIP: 150000 }, sessionCount: 1,
}

const chatResponse = {
  interpretation: {
    chips: [
      { filter: 'keyword', value: '아이유', label: '검색어 · 아이유', source: 'performanceQuery' },
      { filter: 'adjacentOnly', value: true, label: '2매 연석', source: 'query' },
    ],
    filters: {
      dateFrom: null, dateTo: null, time: null, seatTypes: [], seatGrades: [], floors: [], zones: [],
      maxFrontNumber: null, quantity: 2, adjacentOnly: true, keyword: '아이유', deliveryMethods: [], sort: 'PRICE_ASC',
    },
  },
  unsupportedExpressions: [{ expression: '좋은 자리', reason: 'NO_CRITERION' }],
  unresolvedValues: [], fallback: null,
  search: { items: [listing], nextCursor: null, hasNext: false, clearedSelections: [] },
  totalCount: 312,
  refinements: [{ filter: 'seatGrades', value: 'R', label: 'R석', count: 198 }],
}

const filterOptions = {
  totalCount: 198,
  options: {
    seatGrades: [{ value: 'R', label: 'R석', count: 198 }, { value: 'VIP', label: 'VIP석', count: 114 }],
    quantities: [{ value: 2, label: '2매', count: 198 }],
  },
  clearedSelections: [],
}

afterEach(() => vi.unstubAllGlobals())
beforeEach(() => sessionStorage.clear())

describe('ChatSearchPage', () => {
  function stubApi(chat: object = chatResponse, requests: { url: string; init?: RequestInit }[] = [], performances: object[] = []) {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      requests.push({ url, init })
      if (url.includes('/api/search/chat')) return new Response(JSON.stringify(chat), { status: 200 })
      if (url.includes('/api/search/filter-options')) return new Response(JSON.stringify(filterOptions), { status: 200 })
      if (url.includes('/api/search/listings')) {
        return new Response(JSON.stringify({ items: [listing], nextCursor: null, hasNext: false, clearedSelections: [] }), { status: 200 })
      }
      if (url.includes('/api/performances/7')) return new Response(JSON.stringify(performance), { status: 200 })
      if (url.includes('/api/performances?')) return new Response(JSON.stringify({ items: performances, nextCursor: null, hasNext: false }), { status: 200 })
      return new Response(null, { status: 404 })
    }))
    return requests
  }

  const empty = { ...chatResponse, totalCount: 0, refinements: [], search: { items: [], nextCursor: null, hasNext: false, clearedSelections: [] } }
  const chatCalls = (requests: { url: string }[]) => requests.filter(({ url }) => url.includes('/api/search/chat')).length

  it('문장을 보내면 대화에 쌓이고 전체 건수와 좁히기 제안을 함께 보여준다', async () => {
    const requests = stubApi()
    render(<MemoryRouter initialEntries={['/search']}><ChatSearchPage /></MemoryRouter>)

    await userEvent.type(screen.getByLabelText('메시지'), '아이유 좋은 자리')
    await userEvent.click(screen.getByRole('button', { name: '전송' }))

    // 보낸 말이 화면에 남는다 — 이전 맥락이 사라지지 않는 것이 대화 화면의 요점이다.
    expect(await screen.findByText('아이유 좋은 자리')).toBeInTheDocument()
    // 전체 건수와 보여준 수를 같이 말한다(SRCH-BOT-020).
    // 건수와 안내가 한 문단이다 — 안내도 봇이 하는 말의 일부다.
    // 이 응답에는 검색어 조건이 걸려 있으므로 `전체`라고 말하지 않는다.
    expect(await screen.findByText(/312건 중 1건이에요/)).toBeInTheDocument()
    expect(screen.getByText(/'좋은 자리'는 기준을 정할 수 없어서 빼고 찾았어요/)).toBeInTheDocument()
    expect(await screen.findByText('아이유 콘서트')).toBeInTheDocument()
    // 제안은 값별 건수를 달고 온다(SRCH-BOT-021).
    expect(screen.getByRole('button', { name: 'R석 조건 넣기' })).toBeInTheDocument()

    const post = requests.find(({ url }) => url.includes('/api/search/chat'))
    expect(post?.init?.method).toBe('POST')
    expect(new Headers(post?.init?.headers).get('Authorization')).toBe('Bearer mock-token')
  })

  it('좁히기를 고르면 모델을 다시 부르지 않고 필터 검색으로 이어간다', async () => {
    const requests = stubApi()
    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ChatSearchPage /></MemoryRouter>)

    await userEvent.click(await screen.findByRole('button', { name: 'R석 조건 넣기' }))

    await waitFor(() => expect(requests.some(({ url }) => url.includes('/api/search/listings'))).toBe(true))
    // 고른 값은 이미 조건이다. 문장이 아니므로 모델을 다시 부르지 않는다(SRCH-BOT-009).
    expect(requests.filter(({ url }) => url.includes('/api/search/chat'))).toHaveLength(1)
    const get = requests.find(({ url }) => url.includes('/api/search/listings'))!.url
    expect(get).toContain('seatGrades=R')
    expect(get).toContain('keyword=%EC%95%84%EC%9D%B4%EC%9C%A0')
  })

  it('좁히기가 실패하면 그 조건이 남지 않고 다시 시도할 수 있다', async () => {
    const requests: { url: string; init?: RequestInit }[] = []
    let failing = true
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      requests.push({ url, init })
      if (url.includes('/api/search/chat')) return new Response(JSON.stringify(chatResponse), { status: 200 })
      if (url.includes('/api/search/filter-options')) return new Response(JSON.stringify(filterOptions), { status: 200 })
      if (url.includes('/api/search/listings')) {
        if (failing) { failing = false; return new Response(null, { status: 503 }) }
        return new Response(JSON.stringify({ items: [listing], nextCursor: null, hasNext: false, clearedSelections: [] }), { status: 200 })
      }
      if (url.includes('/api/performances/7')) return new Response(JSON.stringify(performance), { status: 200 })
      return new Response(null, { status: 404 })
    }))
    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ChatSearchPage /></MemoryRouter>)

    await userEvent.click(await screen.findByRole('button', { name: 'R석 조건 넣기' }))
    await screen.findByRole('alert')

    // 실패한 조건이 남으면 다음 호출에 얹혀 나간다. 여기서 R석을 빼고 다시 보내야 맞다.
    const retry = screen.getByRole('button', { name: '다시 시도' })
    await userEvent.click(retry)

    const listingCalls = requests.filter(({ url }) => url.includes('/api/search/listings'))
    await waitFor(() => expect(listingCalls.length).toBeGreaterThanOrEqual(2))
    // 재시도는 같은 조건을 한 번 더 보낸다 — 실패한 조건이 누적되지 않는다.
    expect(listingCalls[1].url).toContain('seatGrades=R')
    expect(listingCalls[1].url.match(/seatGrades=/g)).toHaveLength(1)
    // 재시도로 사용자 발화가 두 번 쌓이지 않는다 — 같은 말을 두 번 한 것처럼 보인다.
    // 버튼 이름에도 'R석'이 들어가므로 내 말풍선(Bubble from="me")만 센다.
    expect(screen.getAllByText('R석', { selector: 'div' })).toHaveLength(1)
  })

  it('조건 칩을 지우면 그 조건을 뺀 검색으로 이어간다', async () => {
    const requests = stubApi()
    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ChatSearchPage /></MemoryRouter>)

    // 서버는 `2매 연석`을 한 칩으로 주지만 화면은 조건에서 칩을 다시 만든다 — 수량과
    // 연석은 따로 뺄 수 있어야 한다.
    await userEvent.click(await screen.findByRole('button', { name: '연석만 보기 조건 빼기' }))

    await waitFor(() => expect(requests.some(({ url }) => url.includes('/api/search/listings'))).toBe(true))
    const get = requests.find(({ url }) => url.includes('/api/search/listings'))!.url
    expect(get).not.toContain('adjacentOnly')
    expect(get).toContain('keyword=%EC%95%84%EC%9D%B4%EC%9C%A0')
  })

  it('0건이고 검색어가 공연 하나를 가리키면 그 공연과 조건을 자동구매 등록에 넘긴다', async () => {
    const requests = stubApi({
      ...empty,
      interpretation: { ...chatResponse.interpretation, filters: { ...chatResponse.interpretation.filters, seatTypes: ['RESERVED'], seatGrades: ['VIP'], zones: ['A'], deliveryMethods: ['PIN', 'SHIPPING'] } },
    }, [], [performance])
    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ChatSearchPage /></MemoryRouter>)

    expect(await screen.findByText(/조건에 맞는 매물이 없어요/)).toBeInTheDocument()
    const link = screen.getByRole('link', { name: '이 조건으로 자동구매 걸기' })
    const target = new URL(link.getAttribute('href')!, 'http://x')
    expect(target.pathname).toBe('/agents/new')
    expect(target.searchParams.get('performance')).toBe('7')
    // 공연이 정해졌으면 검색어는 넘기지 않는다 — 폼이 공연 검색칸을 그리지 않는다.
    expect(target.searchParams.has('q')).toBe(false)
    expect(target.searchParams.get('quantity')).toBe('2')
    expect(target.searchParams.get('seatType')).toBe('RESERVED')
    expect(target.searchParams.getAll('seatGrade')).toEqual(['VIP'])
    expect(target.searchParams.getAll('zone')).toEqual(['A'])
    // 폼이 걸 수 없는 전달 방식(`SHIPPING`)은 넘기지 않는다.
    expect(target.searchParams.getAll('delivery')).toEqual(['PIN'])
    const lookup = requests.find(({ url }) => url.includes('/api/performances?'))!.url
    expect(lookup).toContain('q=%EC%95%84%EC%9D%B4%EC%9C%A0')
  })

  it('0건인데 공연이 하나로 정해지지 않으면 `이 조건으로`라고 말하지 않고 검색어를 공연 검색칸에 넘긴다', async () => {
    stubApi(empty, [], [performance, { ...performance, id: 8, title: '아이유 팬미팅' }])
    render(<MemoryRouter initialEntries={['/search?q=아이유']}><ChatSearchPage /></MemoryRouter>)

    const link = await screen.findByRole('link', { name: '자동구매 등록하기' })
    expect(screen.queryByRole('link', { name: '이 조건으로 자동구매 걸기' })).not.toBeInTheDocument()
    const target = new URL(link.getAttribute('href')!, 'http://x')
    expect(target.searchParams.has('performance')).toBe(false)
    expect(target.searchParams.get('q')).toBe('아이유')
    expect(target.searchParams.get('quantity')).toBe('2')
  })

  // 키가 없거나 모델이 죽으면 모든 문장이 이 경로로 온다(SRCH-BOT-018). 여기서 화면이
  // 막히면 사용자에게는 챗봇이 아무것도 못 알아듣는 것으로 보인다.
  it('조건 분석에 실패한 0건은 무엇으로 찾았는지 말하고 다시 말할 길을 준다', async () => {
    stubApi({
      ...chatResponse,
      interpretation: {
        chips: [{ filter: 'keyword', value: '아무말대잔치', label: '검색어 · 아무말대잔치', source: 'fallback' }],
        filters: { ...chatResponse.interpretation.filters, quantity: null, adjacentOnly: null, keyword: '아무말대잔치' },
      },
      unsupportedExpressions: [], unresolvedValues: [],
      fallback: { reason: 'MODEL_API_ERROR', notice: '조건 분석에 실패해 검색어로 조회했습니다' },
      totalCount: 0,
      search: { items: [], nextCursor: null, hasNext: false, clearedSelections: [] },
      refinements: [],
    })
    render(<MemoryRouter initialEntries={['/search/chat?q=아무말대잔치']}><ChatSearchPage /></MemoryRouter>)

    expect(await screen.findByText(/조건 분석에 실패해 검색어로 조회했습니다/)).toBeInTheDocument()
    // 조건을 만들지 못했다고 말해 놓고 `조건에 맞는 매물이 없어요`라고 하면 모순이다.
    expect(screen.queryByText(/조건에 맞는 매물이 없어요/)).not.toBeInTheDocument()
    expect(screen.getByText(/'아무말대잔치'로 찾아봤지만 매물이 없어요/)).toBeInTheDocument()
    // 걸 조건이 없으므로 `이 조건으로`라고 말하지 않는다.
    expect(screen.queryByRole('link', { name: '이 조건으로 자동구매 걸기' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '이번 주말 콘서트 2장' })).toBeInTheDocument()
  })

  // 금액이 있는 상한은 장당 상한 필터가 된다(SRCH-BOT-014). 칩으로 보이고 다음 요청에 실린다.
  // 동반자 나이는 관람연령 필터가 된다(SRCH-BOT-025). 칩으로 보이고 다음 요청에 실린다.
  it('관람연령을 칩으로 보이고 좁히기에 싣는다', async () => {
    const requests = stubApi({
      ...chatResponse,
      interpretation: {
        chips: [{ filter: 'viewerAge', value: 7, label: '만 7세 관람 가능', source: 'slot' }],
        filters: { ...chatResponse.interpretation.filters, keyword: null, quantity: null, adjacentOnly: false, genres: [], viewerAge: 7 },
      },
      unsupportedExpressions: [],
    })
    render(<MemoryRouter initialEntries={['/search/chat?q=7살 아이랑 볼 공연']}><ChatSearchPage /></MemoryRouter>)

    expect(await screen.findByRole('button', { name: '만 7세 관람 가능 조건 빼기' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /R석 조건 넣기/ }))
    await waitFor(() => expect(requests.some((r) => r.url.includes('/api/search/listings') && r.url.includes('viewerAge=7'))).toBe(true))
  })

  it('가격 상한을 칩으로 보이고 좁히기에 싣는다', async () => {
    const requests = stubApi({
      ...chatResponse,
      interpretation: {
        chips: [{ filter: 'maxUnitPrice', value: 100000, label: '장당 100,000원 이하', source: 'slot' }],
        filters: { ...chatResponse.interpretation.filters, keyword: null, quantity: null, adjacentOnly: false, genres: [], maxUnitPrice: 100000 },
      },
      unsupportedExpressions: [],
    })
    render(<MemoryRouter initialEntries={['/search/chat?q=10만 원 이하']}><ChatSearchPage /></MemoryRouter>)

    expect(await screen.findByRole('button', { name: '장당 100,000원 이하 조건 빼기' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /R석 조건 넣기/ }))
    await waitFor(() => expect(requests.some((r) => r.url.includes('/api/search/listings') && r.url.includes('maxUnitPrice=100000'))).toBe(true))
  })

  // 주제는 공연 몇 개로 굳혀 다음 요청에 싣는다. 라벨은 사람이 읽는 이름이라 서버에 보내지 않는다(SRCH-BOT-023).
  it('주제로 찾으면 주제 칩을 보이고, 좁히기에는 공연 집합을 싣고, 칩을 빼면 공연 집합 없이 다시 찾는다', async () => {
    const requests = stubApi({
      ...chatResponse,
      interpretation: {
        chips: [{ filter: 'performanceIds', value: [7], label: '주제 · 애절한 사랑', source: 'themeQuery' }],
        filters: { ...chatResponse.interpretation.filters, keyword: null, quantity: null, adjacentOnly: false, genres: [], performanceIds: [7] },
      },
      unsupportedExpressions: [],
    })
    render(<MemoryRouter initialEntries={['/search/chat?q=애절한 사랑 이야기']}><ChatSearchPage /></MemoryRouter>)

    expect(await screen.findByRole('button', { name: '주제 · 애절한 사랑 조건 빼기' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /R석 조건 넣기/ }))
    await waitFor(() => expect(requests.some((r) => r.url.includes('/api/search/listings') && r.url.includes('seatGrades=R'))).toBe(true))
    const narrowed = requests.filter((r) => r.url.includes('/api/search/'))
    expect(narrowed.every((r) => !r.url.includes('theme='))).toBe(true)
    expect(narrowed.some((r) => r.url.includes('/api/search/listings') && r.url.includes('performanceIds=7'))).toBe(true)

    const before = requests.length
    await userEvent.click((await screen.findAllByRole('button', { name: '주제 · 애절한 사랑 조건 빼기' })).at(-1)!)
    await waitFor(() => expect(requests.slice(before).some((r) => r.url.includes('/api/search/listings'))).toBe(true))
    expect(requests.slice(before).every((r) => !r.url.includes('performanceIds'))).toBe(true)
  })

  // 무엇을 볼지가 없으면 그 자체가 답이다. 조건을 빼고 전체를 보여주면 `뮤지컬`을 물은
  // 사람에게 국악·연극을 내놓게 된다(SRCH-BOT-007).
  it('없는 장르를 물으면 없다고 말하고 있는 장르를 건수와 함께 권한다', async () => {
    stubApi({
      ...chatResponse,
      interpretation: { chips: [], filters: { ...chatResponse.interpretation.filters, keyword: null, genres: [] } },
      unsupportedExpressions: [{ expression: '재밌는', reason: 'NO_CRITERION' }],
      unresolvedValues: [{ filter: 'genres', value: '뮤지컬', reason: 'NOT_FOUND' }],
      totalCount: 0,
      search: { items: [], nextCursor: null, hasNext: false, clearedSelections: [] },
      refinements: [
        { filter: 'genres', value: '연극', label: '연극', count: 149 },
        { filter: 'genres', value: '서양음악(클래식)', label: '서양음악(클래식)', count: 138 },
      ],
    })
    render(<MemoryRouter initialEntries={['/search/chat?q=이번주 재밌는 뮤지컬 없냐']}><ChatSearchPage /></MemoryRouter>)

    expect(await screen.findByText(/뮤지컬 매물이 없어요/)).toBeInTheDocument()
    // `조건에 맞는 매물이 없어요`를 덧붙이지 않는다 — 없다는 말을 두 번 하는 셈이다.
    expect(screen.queryByText(/조건에 맞는 매물이 없어요/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '연극 조건 넣기' })).toHaveTextContent('149')
    // 공연을 가리킬 검색어가 없다. 자동구매는 공연이 필수라 `이 조건으로`가 아니다.
    expect(screen.getByRole('link', { name: '자동구매 등록하기' })).toBeInTheDocument()
  })

  // 날짜도 같은 모양이다. 언제 볼지를 정해서 물었으므로 날짜를 빼고 아무 날짜나 보여주면
  // 답이 아니다. 그리고 ISO를 그대로 읽히지 않는다.
  it('회차가 없는 기간을 물으면 날짜를 사람 말로 알리고 있는 날짜를 권한다', async () => {
    stubApi({
      ...chatResponse,
      interpretation: { chips: [], filters: { ...chatResponse.interpretation.filters, keyword: null, quantity: null } },
      unsupportedExpressions: [],
      unresolvedValues: [
        { filter: 'dateFrom', value: '2027-03-01', reason: 'NOT_FOUND' },
        { filter: 'dateTo', value: '2027-03-31', reason: 'NOT_FOUND' },
      ],
      totalCount: 0,
      search: { items: [], nextCursor: null, hasNext: false, clearedSelections: [] },
      refinements: [{ filter: 'dateFrom', value: '2026-09-20', label: '9월 20일 (일)', count: 87 }],
    })
    render(<MemoryRouter initialEntries={['/search/chat?q=내년 3월 공연']}><ChatSearchPage /></MemoryRouter>)

    expect(await screen.findByText(/3월 1일~3월 31일에는 공연이 없어요/)).toBeInTheDocument()
    expect(screen.queryByText(/2027-03-01/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '9월 20일 (일) 조건 넣기' })).toBeInTheDocument()
  })

  it('전송 버튼을 눌러도 입력창 포커스가 남아 키보드가 닫히지 않는다', async () => {
    stubApi()
    render(<MemoryRouter initialEntries={['/search']}><ChatSearchPage /></MemoryRouter>)

    const box = screen.getByLabelText('메시지')
    expect(box).toHaveAttribute('enterkeyhint', 'send')
    await userEvent.type(box, '아이유')
    await userEvent.click(screen.getByRole('button', { name: '전송' }))
    expect(box).toHaveFocus()
  })

  it('입력 중에는 하단 탭이 물러나므로 입력줄을 화면 바닥으로 내린다', async () => {
    render(<MemoryRouter initialEntries={['/search']}><ChatSearchPage /></MemoryRouter>)
    const form = screen.getByLabelText('메시지').closest('form')!

    expect(form).toHaveClass('bottom-[72px]!')
    await userEvent.click(screen.getByLabelText('메시지'))
    expect(form).not.toHaveClass('bottom-[72px]!')
  })

  it('200자를 넘겨 입력할 수 없다', async () => {
    render(<MemoryRouter initialEntries={['/search']}><ChatSearchPage /></MemoryRouter>)

    // 서버가 201자째를 거부하므로(SRCH-BOT-003) 애초에 쳐지지 않게 한다.
    const box = screen.getByLabelText('메시지')
    await userEvent.type(box, '가'.repeat(201))

    expect((box as HTMLInputElement).value).toHaveLength(200)
  })

  it('캐러셀 안의 카드는 노치 색상이 배경(bg-surface)과 같아 구멍처럼 보인다', async () => {
    stubApi()
    const { container } = render(<MemoryRouter initialEntries={['/search']}><ChatSearchPage /></MemoryRouter>)

    await userEvent.type(screen.getByLabelText('메시지'), '아이유')
    await userEvent.click(screen.getByRole('button', { name: '전송' }))

    // 응답이 나오고 카드가 렌더된다
    await screen.findByText('아이유 콘서트')

    // 캐러셀 안의 카드(compact=true)에서 TicketTear의 노치가 bg-surface를 사용한다
    // 캐러셀은 흰색 섹션 안에 있으므로 노치도 흰색이어야 한다.
    // 클래스 문자열을 통째로 맞추지 않는다. `flex gap-3 rounded-md bg-surface`처럼 이어 붙인
    // 부분열로 찾으면 그 사이에 유틸리티가 하나 끼는 순간(`min-w-0`) 선택자가 죽는다.
    const carouselCard = container.querySelector('section > div:last-child a[class*="rounded-md"][class*="bg-surface"]')
    expect(carouselCard).toBeInTheDocument()

    // 노치가 bg-surface 색상을 가진다 (절취선 끝의 동그란 노치)
    const notches = container.querySelectorAll('section div > div > ul [class*="bg-surface"] [class*="rounded-full"][class*="bg-surface"]')
    expect(notches.length).toBeGreaterThan(0)
  })

  describe('상세에 갔다 돌아오면', () => {
    it('대화와 조건을 되살리고 같은 `?q=`를 모델에 다시 보내지 않는다', async () => {
      const requests = stubApi()
      const first = render(<MemoryRouter initialEntries={['/search/chat?q=아이유']}><ChatSearchPage /></MemoryRouter>)
      await userEvent.click(await screen.findByRole('button', { name: 'R석 조건 넣기' }))
      await screen.findByRole('button', { name: '등급 R 조건 빼기' })
      first.unmount()

      // 뒤로 가기는 같은 히스토리 항목(같은 `location.key`)으로 돌아온다.
      render(<MemoryRouter initialEntries={['/search/chat?q=아이유']}><ChatSearchPage /></MemoryRouter>)
      expect(await screen.findByText(/312건 중 1건이에요/)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: '등급 R 조건 빼기' })).toBeInTheDocument()
      expect(chatCalls(requests)).toBe(1)

      // 되살린 조건 위에서 이어 간다 — 연석을 빼도 앞서 건 등급 R과 검색어는 남는다.
      await userEvent.click(screen.getAllByRole('button', { name: '연석만 보기 조건 빼기' }).at(-1)!)
      await waitFor(() => expect(requests.filter(({ url }) => url.includes('/api/search/listings'))).toHaveLength(2))
      const last = requests.filter(({ url }) => url.includes('/api/search/listings')).at(-1)!.url
      expect(last).toContain('seatGrades=R')
      expect(last).toContain('keyword=')
      expect(chatCalls(requests)).toBe(1)
    })

    it('새로 들어와도 마지막으로 물은 문장과 같으면 다시 묻지 않는다', async () => {
      const requests = stubApi()
      const first = render(<MemoryRouter initialEntries={['/search/chat?q=아이유']}><ChatSearchPage /></MemoryRouter>)
      await screen.findByText(/312건 중 1건이에요/)
      first.unmount()

      render(<MemoryRouter initialEntries={[{ pathname: '/search/chat', search: '?q=아이유', key: 'again' }]}><ChatSearchPage /></MemoryRouter>)
      expect(await screen.findByText(/312건 중 1건이에요/)).toBeInTheDocument()
      expect(chatCalls(requests)).toBe(1)
    })

    it('다른 문장을 들고 새로 들어오면 앞 대화에 이어 묻는다', async () => {
      const requests = stubApi()
      const first = render(<MemoryRouter initialEntries={['/search/chat?q=아이유']}><ChatSearchPage /></MemoryRouter>)
      await screen.findByText(/312건 중 1건이에요/)
      first.unmount()

      render(<MemoryRouter initialEntries={[{ pathname: '/search/chat', search: '?q=아이유 2장', key: 'next' }]}><ChatSearchPage /></MemoryRouter>)
      expect(await screen.findByText('아이유 2장')).toBeInTheDocument()
      await waitFor(() => expect(screen.getAllByText(/312건 중 1건이에요/)).toHaveLength(2))
      expect(screen.getByText('아이유', { selector: 'div' })).toBeInTheDocument()
      expect(chatCalls(requests)).toBe(2)
    })

    it('다른 회원의 대화는 되살리지 않는다', async () => {
      sessionStorage.setItem('ketit:search-chat:2', JSON.stringify({
        turns: [{ role: 'user', text: '남의 질문' }, { role: 'bot', total: 0, items: [], chips: [], refinements: [], message: '남의 답', fallback: false }],
        filters: {}, lastAsked: '남의 질문', entryKey: null,
      }))
      render(<MemoryRouter initialEntries={['/search/chat']}><ChatSearchPage /></MemoryRouter>)
      expect(screen.getByText(/어떤 공연을 찾으세요/)).toBeInTheDocument()
      expect(screen.queryByText('남의 답')).not.toBeInTheDocument()
    })
  })

  describe('새 대화', () => {
    const storageKey = 'ketit:search-chat:1'

    it('대화가 없으면 버튼을 그리지 않는다', () => {
      stubApi()
      render(<MemoryRouter initialEntries={['/search/chat']}><ChatSearchPage /></MemoryRouter>)
      expect(screen.getByText(/어떤 공연을 찾으세요/)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '새 대화' })).not.toBeInTheDocument()
    })

    it('확인하면 턴·조건·저장본을 비우고 입력창으로 포커스를 옮긴다', async () => {
      const requests = stubApi()
      render(<MemoryRouter initialEntries={['/search/chat']}><ChatSearchPage /></MemoryRouter>)
      await userEvent.type(screen.getByLabelText('메시지'), '아이유 좋은 자리')
      await userEvent.click(screen.getByRole('button', { name: '전송' }))
      await userEvent.click(await screen.findByRole('button', { name: 'R석 조건 넣기' }))
      await screen.findByRole('button', { name: '등급 R 조건 빼기' })
      expect(sessionStorage.getItem(storageKey)).not.toBeNull()

      await userEvent.click(screen.getByRole('button', { name: '새 대화' }))
      // 취소하면 그대로다.
      await userEvent.click(await screen.findByRole('button', { name: '취소' }))
      expect(screen.getByRole('button', { name: '등급 R 조건 빼기' })).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: '새 대화' }))
      expect(await screen.findByRole('dialog', { name: '지금 대화를 지우고 새로 시작할까요?' })).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: '새로 시작' }))

      expect(screen.getByText(/어떤 공연을 찾으세요/)).toBeInTheDocument()
      expect(screen.queryByText('아이유 좋은 자리')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '등급 R 조건 빼기' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '새 대화' })).not.toBeInTheDocument()
      expect(sessionStorage.getItem(storageKey)).toBeNull()
      await waitFor(() => expect(screen.getByLabelText('메시지')).toHaveFocus())

      // 조건도 비었다 — 다음 문장은 앞 조건 없이 모델에 간다.
      await userEvent.type(screen.getByLabelText('메시지'), '뮤지컬')
      await userEvent.click(screen.getByRole('button', { name: '전송' }))
      await screen.findByText('뮤지컬')
      await waitFor(() => expect(chatCalls(requests)).toBe(2))
    })

    it('진행 중이던 답이 비운 뒤에 도착해도 되살리지 않는다', async () => {
      let answer!: () => void
      vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/api/search/chat')) {
          await new Promise<void>((resolve) => { answer = resolve })
          return new Response(JSON.stringify(chatResponse), { status: 200 })
        }
        if (url.includes('/api/performances/7')) return new Response(JSON.stringify(performance), { status: 200 })
        return new Response(null, { status: 404 })
      }))
      render(<MemoryRouter initialEntries={['/search/chat']}><ChatSearchPage /></MemoryRouter>)
      await userEvent.type(screen.getByLabelText('메시지'), '아이유')
      await userEvent.click(screen.getByRole('button', { name: '전송' }))
      expect(await screen.findByText('찾고 있어요…')).toBeInTheDocument()
      await waitFor(() => expect(answer).toBeTypeOf('function'))

      await userEvent.click(screen.getByRole('button', { name: '새 대화' }))
      await userEvent.click(await screen.findByRole('button', { name: '새로 시작' }))
      expect(screen.queryByText('찾고 있어요…')).not.toBeInTheDocument()

      answer()
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(screen.queryByText(/312건 중 1건이에요/)).not.toBeInTheDocument()
      expect(screen.getByText(/어떤 공연을 찾으세요/)).toBeInTheDocument()
      expect(sessionStorage.getItem(storageKey)).toBeNull()
    })

    it('`?q=`로 들어온 대화를 비운 뒤 같은 항목으로 돌아와도 그 문장을 다시 보내지 않는다', async () => {
      const requests = stubApi()
      const first = render(<MemoryRouter initialEntries={['/search/chat?q=아이유']}><ChatSearchPage /></MemoryRouter>)
      await screen.findByText(/312건 중 1건이에요/)
      await userEvent.click(screen.getByRole('button', { name: '새 대화' }))
      await userEvent.click(await screen.findByRole('button', { name: '새로 시작' }))
      expect(screen.getByText(/어떤 공연을 찾으세요/)).toBeInTheDocument()
      // 남는 것은 `?q=`를 소비했다는 표식뿐이다.
      expect(JSON.parse(sessionStorage.getItem(storageKey)!)).toEqual({ turns: [], filters: {}, lastAsked: null, entryKey: 'default' })
      first.unmount()

      // 새로고침·뒤로 가기는 같은 히스토리 항목이다.
      render(<MemoryRouter initialEntries={['/search/chat?q=아이유']}><ChatSearchPage /></MemoryRouter>)
      expect(screen.getByText(/어떤 공연을 찾으세요/)).toBeInTheDocument()
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(chatCalls(requests)).toBe(1)
      expect(screen.queryByText('아이유', { selector: 'div' })).not.toBeInTheDocument()
    })
  })
})
