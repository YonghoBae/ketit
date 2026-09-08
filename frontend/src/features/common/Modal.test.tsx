import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Modal from './Modal'

beforeEach(() => {
  for (const method of ['showModal', 'close']) Object.defineProperty(HTMLDialogElement.prototype, method, { configurable: true, value: function(this: HTMLDialogElement) { if (method === 'showModal') this.setAttribute('open', ''); else this.removeAttribute('open') } })
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
it('cycles Tab and Shift+Tab between enabled controls', () => {
  render(<Modal open onClose={() => {}} title="확인"><input aria-label="메모" /><button disabled>처리 중</button><button>확정</button></Modal>)
  const first = screen.getByRole('button', { name: '닫기' }), last = screen.getByRole('button', { name: '확정' })
  first.focus(); fireEvent.keyDown(first, { key: 'Tab', shiftKey: true }); expect(last).toHaveFocus()
  fireEvent.keyDown(last, { key: 'Tab' }); expect(first).toHaveFocus()
})
it('restores focus to the trigger and delegates Escape cancellation', () => {
  const close = vi.fn(); const trigger = document.createElement('button'); document.body.append(trigger); trigger.focus()
  const view = render(<Modal open onClose={close} title="확인">내용</Modal>)
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { bubbles: true, cancelable: true })); expect(close).toHaveBeenCalledTimes(1)
  view.unmount(); expect(trigger).toHaveFocus(); trigger.remove()
})
