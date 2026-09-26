import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Button from './Button'
import TextField from './TextField'
import Modal from './Modal'

for (const method of ['showModal', 'close']) {
  Object.defineProperty(HTMLDialogElement.prototype, method, { configurable: true, writable: true, value() {} })
}

afterEach(() => vi.restoreAllMocks())

describe('shared controls', () => {
  it('blocks duplicate actions while busy', () => {
    const click = vi.fn()
    render(<Button busy onClick={click}>저장 중</Button>)
    fireEvent.click(screen.getByRole('button'))
    expect(click).not.toHaveBeenCalled()
    expect(screen.getByRole('button')).toHaveAttribute('aria-busy', 'true')
  })
  it('associates the label, help and error with the input', () => {
    const { rerender } = render(<TextField label="공연명" hint="공연명을 입력하세요" />)
    const input = screen.getByRole('textbox', { name: '공연명' })
    expect(input).toHaveAccessibleDescription('공연명을 입력하세요')
    // 오류가 있으면 힌트는 화면에서도, 읽는 설명에서도 빠진다 — 같은 규칙이 두 번 찍히지 않게.
    rerender(<TextField label="공연명" hint="공연명을 입력하세요" error="필수 항목입니다" />)
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('필수 항목입니다')
    expect(screen.queryByText('공연명을 입력하세요')).not.toBeInTheDocument()
  })
  it('모달이 제목으로 이름을 얻고 Escape가 닫기 요청으로 온다', async () => {
    // 포커스 가둠·복귀는 Radix Dialog가 맡는다(Modal.test.tsx). 여기서는 공용 컨트롤로서
    // 제목·닫기 신호만 확인한다.
    const close = vi.fn()
    const user = userEvent.setup()
    render(<><button>열기</button><Modal open onClose={close} title="안내">내용</Modal></>)
    expect(screen.getByRole('dialog', { name: '안내' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(close).toHaveBeenCalledOnce()
})
})
