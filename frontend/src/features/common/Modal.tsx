import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useRef, type ReactNode } from 'react'
import Button from './Button'

/**
 * 모달·바텀시트. **동작은 Radix Dialog**(MIT)가, **표면과 전환은 daisyUI 5의 `modal`**이 준다.
 *
 * <p>포커스 가둠·Escape·열릴 때 첫 요소로 이동·닫힐 때 여는 버튼으로 복귀·배경 스크롤 잠금·
 * `aria-modal`과 제목 연결이 전부 Radix 쪽이다. 직접 짤 때는 `<dialog>`의 `showModal`에
 * Tab 순환 코드를 얹어 두었는데, 순환 목록을 셀렉터로 직접 고르다 보니 숨은 요소·비활성
 * 버튼을 매번 걸러야 했고 그 목록이 화면마다 다를 수 있다.
 *
 * <p>`placement="bottom"`이면 아래에서 올라오는 바텀시트이고 데스크톱(`sm` 이상)에서는
 * 가운데로 돌아간다 — 손가락이 닿는 곳은 화면 아래이고 마우스는 아니다.
 *
 * <p>`<dialog>`를 떠나면서 얻는 것이 하나 더 있다. 네이티브 dialog는 닫히는 순간 요소가
 * 사라져 **나갈 때 전환을 줄 수 없었다.** Radix는 닫힘 상태(`data-state="closed"`)를 잠깐
 * 유지하므로 들어올 때와 나갈 때 모두 움직인다.
 */
export default function Modal({ open, onClose, title, children, placement = 'center' }: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  placement?: 'center' | 'bottom'
}) {
  const bottom = placement === 'bottom'
  // 닫힌 뒤 포커스를 여는 버튼으로 돌려놓는다. Radix는 `Dialog.Trigger`를 쓸 때만 그 버튼을
  // 기억하는데 우리는 `open`을 밖에서 넘기므로, 열리는 순간 포커스가 어디 있었는지 직접
  // 붙잡는다. 이게 없으면 닫을 때 포커스가 `body`로 떨어져 키보드 사용자가 처음부터 다시
  // 탭을 눌러야 한다(실측).
  const opener = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (open && document.activeElement instanceof HTMLElement) opener.current = document.activeElement
  }, [open])

  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <Dialog.Portal>
        {/* daisyUI의 `.modal`은 `<dialog>`를 전제로 `[open]`에서 보이게 되어 있다. Radix는
            열릴 때만 렌더하므로 `modal-open`으로 같은 상태를 만든다. */}
        <Dialog.Overlay className="modal-backdrop-fade fixed inset-0 z-[999] bg-black/40" />
        {/* 나가는 움직임은 `index.css`의 키프레임이 준다. Radix가 `animationend`를 기다려
            요소를 떼므로 transition으로는 즉시 사라진다. */}
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            const back = opener.current
            if (!back?.isConnected) return
            event.preventDefault()
            back.focus()
          }}
          className={`modal modal-open pointer-events-none text-ink ${bottom ? 'modal-bottom sm:modal-middle' : ''}`}
        >
          <div className={`modal-box pointer-events-auto overscroll-contain border border-line bg-surface shadow-lg ${
            bottom ? 'max-h-[85dvh] pb-[max(1.5rem,env(safe-area-inset-bottom))]' : 'max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg'}`}>
            <div className="mb-4 flex items-center justify-between gap-4">
              <Dialog.Title className="text-xl font-extrabold">{title}</Dialog.Title>
              <Dialog.Close asChild>
                <Button variant="secondary" aria-label="닫기">×</Button>
              </Dialog.Close>
            </div>
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
