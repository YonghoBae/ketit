import { useEffect, useId, useRef, type ReactNode } from 'react'
import Button from './Button'

/** Native dialog supplies inert background, focus containment and Escape. */
export default function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const node = dialog.current
    if (!node || !open) return
    const previousFocus = document.activeElement
    node.showModal()
    return () => {
      node.close()
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus()
    }
  }, [open])
  return <dialog ref={dialog} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose() }} onKeyDown={(event) => {
    if (event.key !== 'Tab') return
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex]'))
      .filter(node => !node.matches(':disabled, [hidden], [tabindex="-1"]') && node.getClientRects().length > 0)
    const first = controls[0], last = controls.at(-1)
    if (!first) { event.preventDefault(); return }
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }} className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-lg border border-line bg-surface p-6 text-ink shadow-lg backdrop:bg-black/40">
    <div className="mb-4 flex items-center justify-between gap-4"><h2 id={titleId} className="text-xl font-extrabold">{title}</h2><Button variant="secondary" aria-label="닫기" onClick={onClose}>×</Button></div>
    {children}
  </dialog>
}
