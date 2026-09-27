import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, RouterProvider, createMemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import ApiRecentViewedPage from './ApiRecentViewedPage'
import ApiWishlistPage from './ApiWishlistPage'
import { onPerformanceViewed } from '../../api/viewedEvents'
import { BackBarParentContext } from '../../AppShell/backBarParent'

vi.mock('../../auth/AuthProvider', () => ({
  useAuth: () => ({ token: 'test-token', user: { id: 9 }, loading: false, refreshUser: async () => undefined }),
}))

/** 집계 필드 이름이 공연 목록과 같다. 화면이 같은 카드 부품을 쓰기 때문이다. */
const withListings = {
  id: 7, title: '아이유 콘서트', genre: '대중음악', venueName: 'KETIT 홀', posterUrl: null,
  startsOn: '2026-12-01', endsOn: '2026-12-01',
  availableListingCount: 3, lowestNormalPrice: 40000, dutchListingCount: 1, lowestUnitPrice: 36000,
}
const soldOut = {
  id: 8, title: '연극 라면', genre: '연극', venueName: '대학로', posterUrl: null,
  startsOn: '2026-12-10', endsOn: '2026-12-20',
  availableListingCount: 0, lowestNormalPrice: null, dutchListingCount: 0, lowestUnitPrice: null,
}

function stubApi(paths: Record<string, unknown>) {
  const calls: { url: string; method: string }[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    calls.push({ url, method: (init?.method ?? 'GET').toUpperCase() })
    for (const [path, body] of Object.entries(paths)) {
      if (url.includes(path)) return new Response(JSON.stringify(body), { status: 200 })
    }
    return new Response(null, { status: 204 })
  }))
  return calls
}

afterEach(() => vi.unstubAllGlobals())


it('홈에서 최근 본 바로가기로 들어오면 홈을 뒤로가기 대상으로 쓴다', async () => {
  const setParent = vi.fn()
  stubApi({ '/api/performances/viewed': { items: [] } })
  render(
    <BackBarParentContext.Provider value={setParent}>
      <MemoryRouter initialEntries={[{ pathname: '/my/wishlist', search: '?tab=viewed', state: { returnTo: '/' } }]}>
        <ApiWishlistPage />
      </MemoryRouter>
    </BackBarParentContext.Provider>,
  )

  await screen.findByText('최근 본 공연이 없어요')
  expect(setParent).toHaveBeenLastCalledWith('/')
})

it('직접 연 최근 본 화면은 라우트 기본값인 마이페이지 복귀를 유지한다', async () => {
  const setParent = vi.fn()
  stubApi({ '/api/performances/viewed': { items: [] } })
  render(
    <BackBarParentContext.Provider value={setParent}>
      <MemoryRouter initialEntries={['/my/wishlist?tab=viewed']}>
        <ApiWishlistPage />
      </MemoryRouter>
    </BackBarParentContext.Provider>,
  )

  await screen.findByText('최근 본 공연이 없어요')
  expect(setParent).toHaveBeenLastCalledWith(null)
})

it('최근 본 공연은 서버가 준 공연을 그리고 매물 집계도 함께 보여준다', async () => {
  const calls = stubApi({
    '/api/performances/viewed': {
      items: [
        { ...soldOut, viewedAt: '2026-09-17T01:00:00Z', wished: false },
        { ...withListings, viewedAt: '2026-09-17T00:00:00Z', wished: true },
      ],
    },
  })
  render(<MemoryRouter><ApiRecentViewedPage /></MemoryRouter>)

  // 목업 데이터가 아니다 — 실제 조회 기록을 읽는다(S15P21B105-117).
  expect(await screen.findByText('연극 라면')).toBeInTheDocument()
  expect(calls[0].url).toContain('/api/performances/viewed?limit=20')
  const cards = screen.getAllByRole('listitem')
  // 순서는 서버가 준 최근 순 그대로다.
  expect(within(cards[0]).getByText('연극 라면')).toBeInTheDocument()
  expect(within(cards[0]).getByText('판매 중인 매물 없음')).toBeInTheDocument()
  expect(within(cards[1]).getByText('매물 3건')).toBeInTheDocument()
  expect(within(cards[1]).getByText('자동인하 1건')).toBeInTheDocument()
  // 하트 상태는 서버의 wished를 따른다.
  expect(within(cards[1]).getByRole('button', { name: /찜 해제/ })).toBeInTheDocument()
  expect(within(cards[0]).getByRole('button', { name: /찜하기/ })).toBeInTheDocument()
})

it('최근 본 목록에서 하트를 누르면 PUT을 보내고 화면이 먼저 바뀐다', async () => {
  const calls = stubApi({
    '/api/performances/viewed': { items: [{ ...withListings, viewedAt: '2026-09-17T00:00:00Z', wished: false }] },
  })
  const user = userEvent.setup()
  render(<MemoryRouter><ApiRecentViewedPage /></MemoryRouter>)

  await user.click(await screen.findByRole('button', { name: /아이유 콘서트 찜하기/ }))

  expect(screen.getByRole('button', { name: /아이유 콘서트 찜 해제/ })).toBeInTheDocument()
  await waitFor(() => {
    const wish = calls.find((call) => call.url.includes('/api/performances/7/wish'))
    expect(wish?.method).toBe('PUT')
  })
})

it('찜 목록은 매물 0건 공연도 담고 해제해도 목록에서 사라지지 않는다', async () => {
  const calls = stubApi({
    '/api/performances/wishes': {
      items: [{ ...soldOut, wishedAt: '2026-09-16T12:00:00Z' }, { ...withListings, wishedAt: '2026-09-15T12:00:00Z' }],
    },
  })
  const user = userEvent.setup()
  render(<MemoryRouter><ApiWishlistPage /></MemoryRouter>)

  // 매물이 없어져도 찜은 남는다(PERF-WISH-003).
  expect(await screen.findByText('연극 라면')).toBeInTheDocument()
  expect(screen.getAllByRole('listitem')).toHaveLength(2)

  await user.click(screen.getByRole('button', { name: /연극 라면 찜 해제/ }))

  // 카드는 그대로 두고 하트만 바뀐다 — 목록이 손가락 아래에서 움직이면 다음 카드를 잘못 누른다.
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
  expect(screen.getByRole('button', { name: /연극 라면 찜하기/ })).toBeInTheDocument()
  await waitFor(() => {
    const wish = calls.find((call) => call.url.includes('/api/performances/8/wish'))
    expect(wish?.method).toBe('DELETE')
  })
})

it('찜한 것이 없으면 둘러보기 경로를 준다', async () => {
  stubApi({ '/api/performances/wishes': { items: [] } })
  render(<MemoryRouter><ApiWishlistPage /></MemoryRouter>)

  expect(await screen.findByText('찜한 공연이 없어요')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '공연 둘러보기' })).toHaveAttribute('href', '/')
})

// 포스터가 폭 전체인 카드 대신 작은 포스터 + 글의 행이다(S15P21B105-383).
it('최근 본 탭은 행마다 언제 봤는지 적고 찜 탭은 적지 않는다', async () => {
  stubApi({
    '/api/performances/wishes': { items: [{ ...soldOut, wishedAt: '2025-09-16T12:00:00Z' }] },
    '/api/performances/viewed': { items: [{ ...withListings, viewedAt: '2025-09-17T01:00:00Z', wished: false }] },
  })
  const router = createMemoryRouter([{ path: '/my/wishlist', element: <ApiWishlistPage /> }],
    { initialEntries: ['/my/wishlist?tab=viewed'] })
  render(<RouterProvider router={router} />)

  const row = within((await screen.findAllByRole('listitem'))[0])
  expect(row.getByRole('link', { name: '아이유 콘서트' })).toHaveAttribute('href', '/performances/7')
  expect(row.getByText('대중음악 · KETIT 홀')).toBeInTheDocument()
  expect(row.getByText('36,000')).toBeInTheDocument()
  expect(row.getByRole('button', { name: '아이유 콘서트 찜하기' })).toBeInTheDocument()
  const seen = row.getByText('2025년 9월 17일 봄')
  expect(seen.tagName).toBe('TIME')
  expect(seen).toHaveAttribute('dateTime', '2025-09-17T01:00:00Z')

  await userEvent.setup().click(screen.getByRole('button', { name: '찜한 공연' }))
  expect(await screen.findByText('연극 라면')).toBeInTheDocument()
  expect(document.querySelector('li time')).toBeNull()
})

it('찜/최근 본 탭은 ?tab=viewed에 남고 모르는 값은 찜 탭이다', async () => {
  stubApi({
    '/api/performances/wishes': { items: [{ ...soldOut, wishedAt: '2026-09-16T12:00:00Z' }] },
    '/api/performances/viewed': { items: [{ ...withListings, viewedAt: '2026-09-17T00:00:00Z', wished: false }] },
  })
  const router = createMemoryRouter([
    { path: '/my/wishlist', element: <ApiWishlistPage /> },
    { path: '/performances/:performanceId', element: <p>공연 상세</p> },
  ], { initialEntries: ['/my/wishlist?tab=nope'] })
  render(<RouterProvider router={router} />)

  expect(await screen.findByText('연극 라면')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '찜한 공연' })).toHaveAttribute('aria-pressed', 'true')

  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '최근 본' }))
  expect(router.state.location.search).toBe('?tab=viewed')
  expect(router.state.historyAction).toBe('REPLACE')
  expect(await screen.findByText('아이유 콘서트')).toBeInTheDocument()

  // 공연을 봤다 뒤로 와도 `최근 본`이다 — useState였을 때는 `찜한 공연`으로 돌아갔다.
  await router.navigate('/performances/7')
  await screen.findByText('공연 상세')
  await router.navigate(-1)
  expect(await screen.findByText('아이유 콘서트')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '최근 본' })).toHaveAttribute('aria-pressed', 'true')

  await user.click(screen.getByRole('button', { name: '찜한 공연' }))
  expect(router.state.location.search).toBe('')
})

it('찜 목록은 `더 보기`로 다음 커서를 이어 받고 끝나면 버튼이 사라진다', async () => {
  const calls: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    calls.push(url)
    const body = url.includes('cursor=c1')
      ? { items: [{ ...withListings, wishedAt: '2026-09-15T12:00:00Z' }], nextCursor: null, hasNext: false }
      : { items: [{ ...soldOut, wishedAt: '2026-09-16T12:00:00Z' }], nextCursor: 'c1', hasNext: true }
    return new Response(JSON.stringify(body), { status: 200 })
  }))
  const user = userEvent.setup()
  render(<MemoryRouter><ApiWishlistPage /></MemoryRouter>)

  expect(await screen.findByText('연극 라면')).toBeInTheDocument()
  // cursor 없이 부르는 첫 페이지는 예전과 같은 요청이다.
  expect(calls[0]).toContain('/api/performances/wishes?limit=20')
  expect(calls[0]).not.toContain('cursor=')

  await user.click(screen.getByRole('button', { name: '더 보기' }))

  expect(await screen.findByText('아이유 콘서트')).toBeInTheDocument()
  expect(calls[1]).toContain('/api/performances/wishes?limit=20&cursor=c1')
  // 앞 페이지 카드는 그대로 두고 뒤에 붙인다.
  const cards = screen.getAllByRole('listitem')
  expect(cards).toHaveLength(2)
  expect(within(cards[0]).getByText('연극 라면')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
})

it('최근 본 목록의 `더 보기`가 실패하면 받은 카드는 두고 다시 시도할 수 있다', async () => {
  let failNext = true
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes('cursor=v1')) {
      if (failNext) {
        failNext = false
        return new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: '잠시 후 다시 시도해 주세요.' }), { status: 500 })
      }
      return new Response(JSON.stringify({
        items: [{ ...withListings, viewedAt: '2026-09-17T00:00:00Z', wished: false }], nextCursor: null, hasNext: false,
      }), { status: 200 })
    }
    return new Response(JSON.stringify({
      items: [{ ...soldOut, viewedAt: '2026-09-17T01:00:00Z', wished: false }], nextCursor: 'v1', hasNext: true,
    }), { status: 200 })
  }))
  const user = userEvent.setup()
  render(<MemoryRouter><ApiRecentViewedPage /></MemoryRouter>)

  await user.click(await screen.findByRole('button', { name: '더 보기' }))

  expect(await screen.findByText('다음 목록을 불러오지 못했어요.')).toBeInTheDocument()
  expect(screen.getByText('연극 라면')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: '다시 시도' }))

  expect(await screen.findByText('아이유 콘서트')).toBeInTheDocument()
  expect(screen.queryByText('다음 목록을 불러오지 못했어요.')).not.toBeInTheDocument()
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
})

/** 최근 본 목록 GET은 목록을, DELETE는 `deleteStatus`로 답한다. */
function stubViewed(items: unknown[], deleteStatus = 204) {
  const calls: { url: string; method: string }[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = (init?.method ?? 'GET').toUpperCase()
    calls.push({ url, method })
    if (method === 'DELETE') {
      return deleteStatus === 204
        ? new Response(null, { status: 204 })
        : new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: '잠시 후 다시 시도해 주세요.' }), { status: deleteStatus })
    }
    if (url.includes('/api/performances/viewed')) {
      return new Response(JSON.stringify({ items, nextCursor: null, hasNext: false }), { status: 200 })
    }
    return new Response(null, { status: 204 })
  }))
  return calls
}

const viewedTwo = [
  { ...soldOut, viewedAt: '2026-09-17T01:00:00Z', wished: false },
  { ...withListings, viewedAt: '2026-09-17T00:00:00Z', wished: true },
]

// PERF-VIEW-008: 조회 기록은 그대로이고 목록에서만 뺀다.
it('최근 본 행의 ×는 그 줄을 바로 빼고 DELETE를 보낸 뒤 우하단 썸네일을 다시 받게 한다', async () => {
  const calls = stubViewed(viewedTwo)
  const changed = vi.fn()
  const off = onPerformanceViewed(changed)
  const user = userEvent.setup()
  render(<MemoryRouter><ApiRecentViewedPage /></MemoryRouter>)

  await user.click(await screen.findByRole('button', { name: '연극 라면 최근 본 목록에서 삭제' }))

  expect(screen.queryByText('연극 라면')).not.toBeInTheDocument()
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  await waitFor(() => expect(changed).toHaveBeenCalledTimes(1))
  expect(calls.find((call) => call.method === 'DELETE')?.url).toContain('/api/performances/viewed/8')
  // 하트와 ×는 다른 버튼이다 — 한 줄에 둘 다 있고 찜 상태는 그대로다.
  expect(screen.getByRole('button', { name: /아이유 콘서트 찜 해제/ })).toBeInTheDocument()
  off()
})

it('한 줄 지우기가 실패하면 그 줄을 되돌리고 알린다', async () => {
  stubViewed(viewedTwo, 500)
  const changed = vi.fn()
  const off = onPerformanceViewed(changed)
  const user = userEvent.setup()
  render(<MemoryRouter><ApiRecentViewedPage /></MemoryRouter>)

  await user.click(await screen.findByRole('button', { name: '연극 라면 최근 본 목록에서 삭제' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('최근 본 목록에서 지우지 못했어요')
  expect(screen.getByText('연극 라면')).toBeInTheDocument()
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
  expect(changed).not.toHaveBeenCalled()
  off()
})

it('전체 삭제는 확인을 받은 뒤 DELETE를 보내고 목록을 비운다', async () => {
  const calls = stubViewed(viewedTwo)
  const changed = vi.fn()
  const off = onPerformanceViewed(changed)
  const user = userEvent.setup()
  const router = createMemoryRouter([{ path: '/my/wishlist', element: <ApiWishlistPage /> }],
    { initialEntries: ['/my/wishlist?tab=viewed'] })
  render(<RouterProvider router={router} />)

  await screen.findByText('연극 라면')
  await user.click(screen.getByRole('button', { name: '전체 삭제' }))
  const dialog = await screen.findByRole('dialog')
  // 확인 전에는 아무것도 보내지 않는다.
  expect(calls.some((call) => call.method === 'DELETE')).toBe(false)
  await user.click(within(dialog).getByRole('button', { name: '전체 삭제' }))

  expect(await screen.findByText('최근 본 공연이 없어요')).toBeInTheDocument()
  const deleted = calls.filter((call) => call.method === 'DELETE')
  expect(deleted).toHaveLength(1)
  expect(deleted[0].url).toMatch(/\/api\/performances\/viewed$/)
  expect(changed).toHaveBeenCalledTimes(1)
  off()
})

it('전체 삭제가 실패하면 확인창 안에 알리고 목록을 둔다', async () => {
  stubViewed(viewedTwo, 500)
  const user = userEvent.setup()
  render(<MemoryRouter><ApiRecentViewedPage /></MemoryRouter>)

  await screen.findByText('연극 라면')
  await user.click(screen.getByRole('button', { name: '전체 삭제' }))
  const dialog = await screen.findByRole('dialog')
  await user.click(within(dialog).getByRole('button', { name: '전체 삭제' }))

  expect(await within(dialog).findByRole('alert')).toHaveTextContent('지우지 못했어요')
  // 모달이 뒤를 가리므로(aria-hidden) 숨은 요소까지 센다.
  expect(screen.getAllByRole('listitem', { hidden: true })).toHaveLength(2)
})

it('찜 탭에는 ×도 전체 삭제도 없다', async () => {
  stubApi({ '/api/performances/wishes': { items: [{ ...soldOut, wishedAt: '2026-09-16T12:00:00Z' }] } })
  render(<MemoryRouter><ApiWishlistPage /></MemoryRouter>)

  expect(await screen.findByText('연극 라면')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /최근 본 목록에서 삭제/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '전체 삭제' })).not.toBeInTheDocument()
})
