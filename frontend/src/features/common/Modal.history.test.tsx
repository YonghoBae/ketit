import { useRef, useState } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { expect, it, vi } from 'vitest'
import Modal from './Modal'
import { installModalHistory } from './modalHistory'
import UnsavedChangesGuard from './UnsavedChangesGuard'

// jsdom은 `window`에서도 capture 리스너를 먼저 부르지만 실제 브라우저는 등록 순서대로
// 부른다(Chrome 152 실측, S15P21B105-379). 이 파일은 브라우저처럼 `popstate`의 capture를
// 떼고, `main.tsx`처럼 라우터를 만들기 전에 모달 처리기를 등록한다 — 모달이 먼저 받는 것을
// capture가 아니라 등록 순서로 검증한다. 다른 모달 테스트와 섞으면 먼저 열린 모달이 처리기를
// 등록해 버려 순서를 검증할 수 없으므로 파일을 나눈다.
const addEventListener = window.addEventListener.bind(window)
window.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) =>
  addEventListener(type, listener, type !== 'popstate' ? options : typeof options === 'object' ? { ...options, capture: false } : false)) as typeof window.addEventListener
installModalHistory()

const settle = () => new Promise(resolve => setTimeout(resolve, 20))

it('작성 중 화면에서 시트를 골라 닫아도 새로고침(history.go(0))을 부르지 않는다', async () => {
  window.history.replaceState({ idx: 0 }, '', '/search')
  function Form() {
    const saved = useRef(false)
    const [value, setValue] = useState('')
    const [date, setDate] = useState('')
    const [picker, setPicker] = useState(false)
    return <>
      <input aria-label="내용" value={value} onChange={event => setValue(event.target.value)} />
      <button onClick={() => setPicker(true)}>날짜 고르기</button>
      <p>{date || '날짜 없음'}</p>
      <Modal open={picker} onClose={() => setPicker(false)} title="날짜" placement="bottom">
        <button onClick={() => { setDate('10월 3일'); setPicker(false) }}>10월 3일</button>
      </Modal>
      {value && <UnsavedChangesGuard saved={saved} />}
    </>
  }
  const router = createBrowserRouter([{ path: '/search', element: <p>검색 결과</p> }, { path: '/edit', element: <Form /> }])
  const view = render(<RouterProvider router={router} />)
  const go = vi.spyOn(window.history, 'go')
  try {
    await act(async () => { await router.navigate('/edit') })
    fireEvent.change(screen.getByLabelText('내용'), { target: { value: '수정 중' } })
    fireEvent.click(screen.getByRole('button', { name: '날짜 고르기' }))
    fireEvent.click(screen.getByRole('button', { name: '10월 3일' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '날짜' })).not.toBeInTheDocument())
    await settle()

    expect(go).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog', { name: '입력 중인 내용을 삭제할까요?' })).not.toBeInTheDocument()
    expect(screen.getByText('10월 3일')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/edit')
    expect(window.history.state).not.toHaveProperty('ketitModal')
  } finally {
    view.unmount()
    router.dispose()
  }
})

