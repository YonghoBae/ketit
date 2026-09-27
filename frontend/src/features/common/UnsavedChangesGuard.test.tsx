import { useRef, useState } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { expect, it, vi } from 'vitest'
import Modal from './Modal'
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

// 모달 처리기가 라우터보다 늦게 등록되면(실제 브라우저는 `window` 리스너를 capture와 관계없이
// 등록 순서대로 부른다) 표식 되감기를 라우터가 먼저 받는다. 라우터는 표식을 몰라 delta 0으로
// 읽고, 막으면 `history.go(0)` — 새로고침 확인창 — 을 부른다(S15P21B105-379). 같은 칸으로의
// 이동은 막지 않아야 한다. 이 파일에서는 이 테스트가 처음으로 모달 표식을 쓴다.
it('라우터가 모달 표식 되감기를 먼저 받아도 이탈 확인과 새로고침이 일어나지 않는다', async () => {
  const addEventListener = window.addEventListener
  const bound = addEventListener.bind(window)
  window.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) =>
    bound(type, listener, type !== 'popstate' ? options : typeof options === 'object' ? { ...options, capture: false } : false)) as typeof window.addEventListener
  window.history.replaceState({ idx: 0 }, '', '/search')
  function Picker() {
    const saved = useRef(false)
    const [value, setValue] = useState('')
    const [picker, setPicker] = useState(false)
    return <>
      <input aria-label="내용" value={value} onChange={event => setValue(event.target.value)} />
      <button onClick={() => setPicker(true)}>날짜 고르기</button>
      <Modal open={picker} onClose={() => setPicker(false)} title="날짜" placement="bottom">
        <button onClick={() => setPicker(false)}>10월 3일</button>
      </Modal>
      {value && <UnsavedChangesGuard saved={saved} />}
    </>
  }
  const router = createBrowserRouter([{ path: '/search', element: <p>검색 결과</p> }, { path: '/edit', element: <Picker /> }])
  const view = render(<RouterProvider router={router} />)
  const go = vi.spyOn(window.history, 'go')
  try {
    await act(async () => { await router.navigate('/edit') })
    fireEvent.change(screen.getByLabelText('내용'), { target: { value: '수정 중' } })
    // 선택으로 닫기 — 모달이 `history.back()`으로 표식을 되감는다.
    fireEvent.click(screen.getByRole('button', { name: '날짜 고르기' }))
    fireEvent.click(screen.getByRole('button', { name: '10월 3일' }))
    await waitFor(() => expect(window.history.state).not.toHaveProperty('ketitModal'))
    // 뒤로 제스처로 닫기.
    fireEvent.click(screen.getByRole('button', { name: '날짜 고르기' }))
    await waitFor(() => expect(window.history.state).toHaveProperty('ketitModal'))
    act(() => window.history.back())
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '날짜' })).not.toBeInTheDocument())
    await new Promise(resolve => setTimeout(resolve, 20))

    expect(go).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog', { name: '입력 중인 내용을 삭제할까요?' })).not.toBeInTheDocument()
    expect(window.location.pathname).toBe('/edit')
    expect(screen.getByLabelText('내용')).toHaveValue('수정 중')
  } finally {
    window.addEventListener = addEventListener
    vi.restoreAllMocks()
    view.unmount()
    router.dispose()
    window.history.replaceState(null, '', '/')
  }
})
