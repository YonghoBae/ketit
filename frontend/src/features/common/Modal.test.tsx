import { useRef, useState } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import Modal from './Modal'
import { hasPendingBack } from './modalHistory'
import UnsavedChangesGuard from './UnsavedChangesGuard'

// jsdom의 `history.back()`은 다음 틱에 `popstate`를 보낸다.
const settle = () => new Promise(resolve => setTimeout(resolve, 20))

// 모달이 닫히며 부른 되감기가 다음 테스트로 새지 않도록 그 `popstate`가 올 때까지 기다린다.
// 20ms만 기다리던 때는 느린 CI에서 되감기가 다음 테스트까지 남아 새 모달이 표식을 쌓지 못했다
// (`expected 3 to be 4`, MR !471 빌드). `back()`을 30ms 늦추면 로컬에서도 같은 실패가 난다.
afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  await settle()
  await waitFor(() => expect(hasPendingBack()).toBe(false))
  window.history.replaceState(null, '', '/')
})

function Toggle({ busy = false, children }: { busy?: boolean; children?: React.ReactNode }) {
  const [open, setOpen] = useState(true)
  return <>
    <p>{open ? '열림' : '닫힘'}</p>
    <Modal open={open} onClose={() => { if (!busy) setOpen(false) }} title="시트">{children}</Modal>
  </>
}

// 포커스 가둠·Escape·복귀는 Radix Dialog가 맡는다. 우리가 지킬 계약은 "닫아 달라는 신호가
// onClose로 온다"와 "제목이 대화상자의 이름이 된다" 둘이다.
it('Escape로 닫기를 요청하고 제목이 대화상자 이름이 된다', async () => {
  const close = vi.fn()
  const user = userEvent.setup()
  render(<Modal open onClose={close} title="안내">내용</Modal>)

  expect(screen.getByRole('dialog', { name: '안내' })).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(close).toHaveBeenCalledTimes(1)
})

it('닫기 버튼도 같은 신호를 보낸다', async () => {
  const close = vi.fn()
  const user = userEvent.setup()
  render(<Modal open onClose={close} title="안내">내용</Modal>)

  await user.click(screen.getByRole('button', { name: '닫기' }))
  expect(close).toHaveBeenCalledTimes(1)
})

it('열릴 때 안쪽으로 포커스가 들어오고 배경 요소는 가려진다', () => {
  const trigger = document.createElement('button')
  document.body.append(trigger)
  trigger.focus()
  render(<Modal open onClose={() => {}} title="확인"><button>확정</button></Modal>)

  // Radix가 열릴 때 대화상자 안으로 포커스를 옮긴다 — 배경 버튼에 남아 있지 않다.
  expect(trigger).not.toHaveFocus()
  expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
  trigger.remove()
})

it('닫혀 있으면 아무것도 그리지 않는다', () => {
  render(<Modal open={false} onClose={() => {}} title="안내">내용</Modal>)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.queryByText('내용')).not.toBeInTheDocument()
})

it('열리면 history에 표식을 쌓고 뒤로 제스처가 그 모달을 닫는다', async () => {
  window.history.replaceState({ usr: null, key: 'abc', idx: 3 }, '', '/sell')
  render(<Toggle />)
  // 라우터 상태는 그대로 두고 표식과 한 칸 올린 idx만 얹는다. 주소도 그대로다.
  expect(window.history.state).toMatchObject({ key: 'abc', idx: 4 })
  expect(window.location.pathname).toBe('/sell')

  act(() => window.history.back())
  expect(await screen.findByText('닫힘')).toBeInTheDocument()
  expect(window.history.state).toEqual({ usr: null, key: 'abc', idx: 3 })
})

it('닫기 버튼으로 닫으면 쌓은 항목을 history.back으로 되감는다', async () => {
  window.history.replaceState({ idx: 0 }, '', '/')
  const back = vi.spyOn(window.history, 'back')
  const user = userEvent.setup()
  render(<Toggle />)

  await user.click(screen.getByRole('button', { name: '닫기' }))
  expect(screen.getByText('닫힘')).toBeInTheDocument()
  await waitFor(() => expect(back).toHaveBeenCalledTimes(1))
  await waitFor(() => expect(window.history.state).toEqual({ idx: 0 }))
})

it('시트 위 확인창이 열려 있으면 뒤로는 맨 위 확인창만 닫는다', async () => {
  window.history.replaceState({ idx: 0 }, '', '/')
  const sheet = vi.fn()
  function Nested() {
    const [confirm, setConfirm] = useState(true)
    return <Modal open onClose={sheet} title="시트">
      <Modal open={confirm} onClose={() => setConfirm(false)} title="확인">확인창</Modal>
    </Modal>
  }
  render(<Nested />)
  expect(screen.getByRole('dialog', { name: '확인' })).toBeInTheDocument()

  act(() => window.history.back())
  await waitFor(() => expect(screen.queryByRole('dialog', { name: '확인' })).not.toBeInTheDocument())
  expect(sheet).not.toHaveBeenCalled()

  act(() => window.history.back())
  await waitFor(() => expect(sheet).toHaveBeenCalledTimes(1))
})

it('진행 중이라 닫기를 무시하는 모달은 뒤로 뒤에도 표식을 다시 쌓는다', async () => {
  window.history.replaceState({ idx: 0 }, '', '/')
  render(<Toggle busy />)

  act(() => window.history.back())
  await waitFor(() => expect(window.history.state).toMatchObject({ idx: 1 }))
  expect(screen.getByText('열림')).toBeInTheDocument()
  // 다음 뒤로도 모달이 받는다 — 화면 밖으로 새지 않는다.
  act(() => window.history.back())
  await waitFor(() => expect(window.history.state).toMatchObject({ idx: 1 }))
  expect(screen.getByText('열림')).toBeInTheDocument()
})

it('모달 안에서 라우트가 바뀌어 닫히면 되감지 않는다', async () => {
  window.history.replaceState({ idx: 0 }, '', '/')
  const back = vi.spyOn(window.history, 'back')
  const view = render(<Modal open onClose={() => {}} title="시트">내용</Modal>)
  // 링크 클릭은 라우터가 표식 없는 새 항목을 쌓는다.
  window.history.pushState({ idx: 2 }, '', '/listings/7')
  view.rerender(<Modal open={false} onClose={() => {}} title="시트">내용</Modal>)
  await settle()
  expect(back).not.toHaveBeenCalled()
  expect(window.location.pathname).toBe('/listings/7')
})

it('StrictMode의 effect 두 번 실행에도 표식은 하나다', async () => {
  window.history.replaceState({ idx: 0 }, '', '/')
  const { StrictMode } = await import('react')
  const length = window.history.length
  render(<StrictMode><Toggle /></StrictMode>)
  await settle()
  expect(window.history.length).toBe(length + 1)
  expect(window.history.state).toMatchObject({ idx: 1 })
})

it('작성 중 화면에서도 뒤로는 시트만 닫고 이탈 확인을 띄우지 않는다', async () => {
  window.history.replaceState({ idx: 0 }, '', '/search')
  function Form() {
    const saved = useRef(false)
    const [value, setValue] = useState('')
    const [picker, setPicker] = useState(false)
    return <>
      <input aria-label="내용" value={value} onChange={event => setValue(event.target.value)} />
      <button onClick={() => setPicker(true)}>날짜 고르기</button>
      <Modal open={picker} onClose={() => setPicker(false)} title="날짜" placement="bottom">달력</Modal>
      {value && <UnsavedChangesGuard saved={saved} />}
    </>
  }
  const router = createBrowserRouter([{ path: '/search', element: <p>검색 결과</p> }, { path: '/edit', element: <Form /> }])
  const view = render(<RouterProvider router={router} />)
  try {
    await act(async () => { await router.navigate('/edit') })
    fireEvent.change(screen.getByLabelText('내용'), { target: { value: '수정 중' } })
    fireEvent.click(screen.getByRole('button', { name: '날짜 고르기' }))
    expect(screen.getByRole('dialog', { name: '날짜' })).toBeInTheDocument()

    act(() => window.history.back())
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '날짜' })).not.toBeInTheDocument())
    await settle()
    expect(screen.queryByRole('dialog', { name: '입력 중인 내용을 삭제할까요?' })).not.toBeInTheDocument()
    expect(window.location.pathname).toBe('/edit')
    expect(screen.getByLabelText('내용')).toHaveValue('수정 중')

    // 시트가 닫힌 뒤의 뒤로는 평소대로 이탈 확인이 받는다.
    act(() => window.history.back())
    expect(await screen.findByRole('dialog', { name: '입력 중인 내용을 삭제할까요?' })).toBeInTheDocument()
  } finally {
    view.unmount()
    router.dispose()
  }
})

// 버튼 줄이 본문 끝에 있으면 값이 많을 때 끝까지 내려야 눌렀다. 본문만 스크롤한다.
it('바텀시트의 footer는 스크롤 칸 밖에 두고 안전 영역을 비운다', () => {
  render(<Modal open onClose={() => {}} title="필터" placement="bottom" footer={<button>적용</button>}><button>값</button></Modal>)

  const body = screen.getByRole('button', { name: '값' }).parentElement!
  const footer = screen.getByRole('button', { name: '적용' }).parentElement!
  expect(body).toHaveClass('overflow-y-auto', 'overscroll-contain', 'flex-1')
  expect(body.contains(footer)).toBe(false)
  expect(footer).toHaveClass('shrink-0')
  expect(footer.className).toContain('safe-area-inset-bottom')
})
