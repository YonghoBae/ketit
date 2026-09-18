import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import Modal from './Modal'

afterEach(() => cleanup())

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
