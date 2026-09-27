import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, expect, it } from 'vitest'
import App from '../App'
import { StoreProvider } from '../data/store'
import BackBar from './BackBar'
import { useHistoryTrail } from './historyTrail'

afterEach(() => window.history.replaceState(null, ''))

/** `App` 없이 백바만 그릴 때도 라우터 이동을 받아 적는다 — 실제로는 `App`이 한다. */
function TrackedBackBar(props: { title: string; parent?: string }) {
  useHistoryTrail()
  return <BackBar {...props} />
}

function renderApp(path: string) {
  const router = createMemoryRouter([{ path: '*', element: <StoreProvider><App /></StoreProvider> }], {
    initialEntries: [path],
  })
  render(<RouterProvider router={router} />)
  return router
}

async function go(router: ReturnType<typeof renderApp>, path: string, options?: { replace?: boolean }) {
  await act(() => router.navigate(path, options))
}

async function back() {
  fireEvent.click(await screen.findByRole('button', { name: '뒤로' }))
}

it('직접 진입 후 replace로 key가 바뀌어도 이전 항목이 없으면 홈으로 이동한다', async () => {
  window.history.replaceState({ idx: 0 }, '')
  const router = createMemoryRouter([{ path: '*', element: <BackBar title="상세" /> }], {
    initialEntries: [{ pathname: '/sell/1/edit', key: 'replaced-entry' }],
  })
  render(<RouterProvider router={router} />)
  const back = screen.getByRole('button', { name: '뒤로' })
  expect(back).toHaveClass('size-11')
  fireEvent.click(back)
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  expect(router.state.historyAction).toBe('REPLACE')
})

it('상위 화면이 없으면 검색 조건과 해시를 포함한 직전 위치로 이동한다', async () => {
  window.history.replaceState({ idx: 1 }, '')
  const router = createMemoryRouter([{ path: '*', element: <BackBar title="상세" /> }], {
    initialEntries: ['/search?q=concert#results', '/tickets/1'],
  })
  render(<RouterProvider router={router} />)
  fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/search'))
  expect(router.state.location.search).toBe('?q=concert')
  expect(router.state.location.hash).toBe('#results')
})

it('바로 앞 항목이 상위 화면이면 한 칸 되감는다 — 쿼리가 달라도 경로가 같으면 그 화면이다', async () => {
  const router = createMemoryRouter([{ path: '*', element: <TrackedBackBar title="판매 관리" parent="/my" /> }], {
    initialEntries: ['/my?from=tab'],
  })
  render(<RouterProvider router={router} />)
  await act(() => router.navigate('/my/listings'))
  fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/my'))
  expect(router.state.historyAction).toBe('POP')
  expect(router.state.location.search).toBe('?from=tab')
})

it('다른 화면에서 들어왔으면 히스토리를 되감지 않고 상위 화면을 replace로 연다', async () => {
  // 매물 상세의 `판매 관리` 링크로 들어온 경우다. 예전엔 뒤로가 매물 상세로 돌아갔다.
  const router = createMemoryRouter([{ path: '*', element: <TrackedBackBar title="판매 관리" parent="/my" /> }], {
    initialEntries: ['/tickets/7'],
  })
  render(<RouterProvider router={router} />)
  await act(() => router.navigate('/my/listings'))
  fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/my'))
  expect(router.state.historyAction).toBe('REPLACE')
})

it('직접 진입해 앞 항목을 모르면 상위 화면을 replace로 연다', async () => {
  window.history.replaceState({ idx: 3 }, '')
  const router = createMemoryRouter([{ path: '*', element: <TrackedBackBar title="판매 관리" parent="/my" /> }], {
    initialEntries: ['/my/listings'],
  })
  render(<RouterProvider router={router} />)
  fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/my'))
  expect(router.state.historyAction).toBe('REPLACE')
})

it.each([
  ['/lastcall', '임박 공연'],
  ['/lastcall?view=list&date=2026-09-30', '임박 공연'],
  // 두 화면은 실제 API에서만 라우트가 열리지만(테스트는 목업), 백바는 경로로 고르는
  // `chromeByRoute`의 줄이 그린다 — 여기서 확인하는 것은 그 줄이다.
  ['/dutch', '자동인하 티켓'],
  ['/recent', '신규 티켓'],
])(
  '홈에서 %s로 들어왔으면 백바가 홈을 새로 열지 않고 히스토리를 한 칸 되감는다',
  async (path, title) => {
    // 홈을 replace로 새로 열면 이동 유형이 REPLACE라 스크롤이 맨 위로 가고, 히스토리에 홈이
    // 두 칸 남는다. POP이어야 `ScrollRestoration`이 `전체보기`를 눌렀던 자리로 되돌린다
    // (S15P21B105-331). 상위 화면이 홈이고 바로 앞 항목이 홈이라 되감는다.
    const router = renderApp('/')
    await go(router, path)
    expect((await screen.findAllByText(title)).length).toBeGreaterThan(0)
    await back()
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(router.state.historyAction).toBe('POP')
  },
)

it('임박 공연에서 날짜를 바꿔도(replace) 앞 항목은 그대로 홈이라 되감는다', async () => {
  const router = renderApp('/')
  await go(router, '/lastcall')
  await go(router, '/lastcall?date=2026-09-29', { replace: true })
  await go(router, '/lastcall?date=2026-09-30', { replace: true })
  await back()
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  expect(router.state.historyAction).toBe('POP')
})

it('판매 관리: 매물 상세에서 들어와도 뒤로는 마이페이지다', async () => {
  const router = renderApp('/tickets/day6')
  await go(router, '/my/listings')
  await back()
  await waitFor(() => expect(router.state.location.pathname).toBe('/my'))
  expect(router.state.historyAction).toBe('REPLACE')
})

it('판매 관리: 마이페이지에서 들어왔으면 한 칸 되감는다', async () => {
  const router = renderApp('/my')
  await go(router, '/my/listings')
  await back()
  await waitFor(() => expect(router.state.location.pathname).toBe('/my'))
  expect(router.state.historyAction).toBe('POP')
})

it('판매 관리: 판매 등록을 저장해 replace로 돌아온 뒤에도 뒤로는 마이페이지다', async () => {
  // 등록 시트가 저장 후 `/my/listings`로 replace한다. 앞 항목은 시트를 연 판매 관리라
  // 히스토리 뒤로면 판매 관리가 한 번 더 나왔다.
  const router = renderApp('/my')
  await go(router, '/my/listings')
  await go(router, '/sell')
  await go(router, '/my/listings', { replace: true })
  await back()
  await waitFor(() => expect(router.state.location.pathname).toBe('/my'))
})

it('티켓 상세의 뒤로는 그 티켓의 공연 상세다', async () => {
  // 목업의 공연은 공연명으로 묶고 첫 티켓의 id를 쓴다(`data/performances.ts`).
  const router = renderApp('/')
  await go(router, '/search')
  await go(router, '/tickets/deathnote')
  expect((await screen.findAllByText('티켓 상세')).length).toBeGreaterThan(0)
  await back()
  await waitFor(() => expect(router.state.location.pathname).toBe('/performances/deathnote'))
  expect(router.state.historyAction).toBe('REPLACE')
})

it('공연 상세에서 들어온 티켓 상세는 한 칸 되감아 공연 상세로 돌아간다', async () => {
  const router = renderApp('/performances/deathnote')
  await go(router, '/tickets/deathnote')
  expect((await screen.findAllByText('티켓 상세')).length).toBeGreaterThan(0)
  await back()
  await waitFor(() => expect(router.state.location.pathname).toBe('/performances/deathnote'))
  expect(router.state.historyAction).toBe('POP')
})
