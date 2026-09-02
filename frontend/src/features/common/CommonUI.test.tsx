import { fireEvent, render, screen } from '@testing-library/react'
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
    render(<TextField label="공연명" hint="공연명을 입력하세요" error="필수 항목입니다" />)
    const input = screen.getByRole('textbox', { name: '공연명' })
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('공연명을 입력하세요 필수 항목입니다')
  })
  it('opens a native modal, handles Escape and restores the opener', () => {
    // jsdom does not implement native dialog; focus trapping requires browser QA.
    vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function(this: HTMLDialogElement) { this.setAttribute('open', '') })
    vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function(this: HTMLDialogElement) { this.removeAttribute('open') })
    const close = vi.fn()
    const view = render(<><button>열기</button><Modal open={false} onClose={close} title="안내">내용</Modal></>)
    const opener = screen.getByRole('button', { name: '열기' }); opener.focus()
    view.rerender(<><button>열기</button><Modal open onClose={close} title="안내">내용</Modal></>)
    const dialog = screen.getByRole('dialog', { name: '안내' })
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(close).toHaveBeenCalledOnce()
    view.rerender(<><button>열기</button><Modal open={false} onClose={close} title="안내">내용</Modal></>)
    expect(opener).toHaveFocus()
  })
})
