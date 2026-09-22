import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, expect, it } from 'vitest'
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
  // 임박 공연이 이 설정을 쓴다. 날짜를 눌러 가며 쌓인 히스토리를 하나씩 되짚지 않고
  // 홈으로 나간다. push가 아니라 replace여야 뒤로가기가 도로 이 화면으로 돌아오지 않는다.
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
