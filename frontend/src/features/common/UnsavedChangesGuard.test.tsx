import { useRef, useState } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { expect, it } from 'vitest'
import UnsavedChangesGuard from './UnsavedChangesGuard'
import BackBar from '../../AppShell/BackBar'

function Form() {
  const [value, setValue] = useState('')
  const saved = useRef(false)
  return <><BackBar title="수정" /><input aria-label="내용" value={value} onChange={event => setValue(event.target.value)} />
    {value && <UnsavedChangesGuard saved={saved} />}</>
}

it('브라우저 뒤로가기를 취소하면 URL과 입력을 보존하고 재시도 후 확인하면 이전 검색으로 돌아간다', async () => {
  window.history.replaceState({ idx: 0 }, '', '/search?q=music')
  const router = createBrowserRouter([{ path: '/search', element: <p>검색 결과</p> }, { path: '/edit', element: <Form /> }])
  const view = render(<RouterProvider router={router} />)
  try {
    await act(async () => { await router.navigate('/edit') })
    fireEvent.change(screen.getByLabelText('내용'), { target: { value: '수정 중' } })
    act(() => window.history.back())
    fireEvent.click(await screen.findByRole('button', { name: '계속 작성' }))
    // `blocker.reset()`이 주소를 되돌리는 것은 비동기다. POP은 이미 일어난 뒤라 브라우저
    // 주소가 먼저 `/search`로 바뀌고, react-router가 그다음 tick에 `/edit`을 다시 밀어 넣는다.
    // 클릭 직후 동기로 읽으면 되돌리기 전 값이 잡힌다.
    await waitFor(() => expect(window.location.pathname).toBe('/edit'))
    expect(screen.getByLabelText('내용')).toHaveValue('수정 중')
    act(() => window.history.back())
    fireEvent.click(await screen.findByRole('button', { name: '나가기' }))
    await screen.findByText('검색 결과')
    await waitFor(() => expect(window.location.search).toBe('?q=music'))
  } finally {
    view.unmount()
    router.dispose()
    window.history.replaceState(null, '', '/')
  }
})

it('라우터를 새로 마운트해도 브라우저에 남은 이전 항목으로 돌아간다', async () => {
  window.history.replaceState({ idx: 0 }, '', '/search?q=music')
  const routes = [{ path: '/search', element: <p>검색 결과</p> }, { path: '/edit', element: <Form /> }]
  const first = createBrowserRouter(routes)
  const firstView = render(<RouterProvider router={first} />)
  await act(async () => { await first.navigate('/edit') })
  firstView.unmount()
  first.dispose()
  const reloaded = createBrowserRouter(routes)
  const view = render(<RouterProvider router={reloaded} />)
  try {
    fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
    await screen.findByText('검색 결과')
    expect(window.location.search).toBe('?q=music')
  } finally {
    view.unmount()
    reloaded.dispose()
    window.history.replaceState(null, '', '/')
  }
})
