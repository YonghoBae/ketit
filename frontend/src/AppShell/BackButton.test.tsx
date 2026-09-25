import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, expect, it } from 'vitest'
import App from '../App'
import { StoreProvider } from '../data/store'
import BackBar from './BackBar'

afterEach(() => window.history.replaceState(null, ''))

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

it('`backTo`가 있으면 히스토리가 쌓여 있어도 그 자리로 replace한다', async () => {
  // 지금 이 설정을 쓰는 라우트는 없다. push가 아니라 replace여야 뒤로가기가 도로 이
  // 화면으로 돌아오지 않는다.
  window.history.replaceState({ idx: 3 }, '')
  const router = createMemoryRouter([{ path: '*', element: <BackBar title="임박 공연" backTo="/" /> }], {
    initialEntries: ['/', '/lastcall', '/lastcall?date=2026-09-29', '/lastcall?date=2026-09-30'],
  })
  render(<RouterProvider router={router} />)
  fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  expect(router.state.location.search).toBe('')
  expect(router.state.historyAction).toBe('REPLACE')
})

it('이전 항목이 있으면 검색 조건과 해시를 포함한 직전 위치로 이동한다', async () => {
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
    // 두 칸 남는다. POP이어야 `ScrollRestoration`이 `전체보기`를 눌렀던 자리로 되돌린다.
    window.history.replaceState({ idx: 1 }, '')
    const router = createMemoryRouter([{ path: '*', element: <StoreProvider><App /></StoreProvider> }], {
      initialEntries: ['/', path],
    })
    render(<RouterProvider router={router} />)
    expect((await screen.findAllByText(title)).length).toBeGreaterThan(0)
    fireEvent.click(await screen.findByRole('button', { name: '뒤로' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(router.state.historyAction).toBe('POP')
  },
)
