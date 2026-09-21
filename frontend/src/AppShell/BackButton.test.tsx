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
