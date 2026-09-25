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
 * <p>`tall`은 화면 하나가 통째로 들어오는 시트다(판매 등록). **모바일에서는 화면을 전부
 * 덮는다** — 당근·번개장터의 글쓰기처럼 새 페이지로 읽혀야지, 뒤가 비치는 반쪽 시트로
 * 보이면 "지금 어디에 있나"가 흐려진다. 데스크톱(`sm` 이상)은 평소대로 가운데 모달이다.
 *
 * <p>세로는 머리(제목·닫기)·본문(스크롤)의 두 칸이다. 본문만 `flex-1`로 늘어나므로 긴 폼을
 * 스크롤해도 닫기가 위로 사라지지 않고, 본문이 짧아도 안쪽 `mt-auto` 버튼바가 화면 바닥에
 * 붙는다. 안쪽 여백은 `p-4`라 본문이 쓰는 `-mx-4`(고정 버튼바)가 가장자리에 정확히 닿는다.
 *
 * <p>`<dialog>`를 떠나면서 얻는 것이 하나 더 있다. 네이티브 dialog는 닫히는 순간 요소가
 * 사라져 **나갈 때 전환을 줄 수 없었다.** Radix는 닫힘 상태(`data-state="closed"`)를 잠깐
 * 유지하므로 들어올 때와 나갈 때 모두 움직인다.
 *
 * <p>`viewer`는 사진 한 장을 크게 보는 검은 전체 화면이다(채팅 사진). 흰 상자·제목 줄 없이
 * 닫기 버튼만 위에 띄우고, 제목은 대화상자 이름으로만 남긴다. 모달로 만든 까닭은 포커스
 * 가둠·Escape·배경 스크롤 잠금을 그대로 받기 위해서다. 핀치 확대는 막지 않는다 — Radix의
 * 스크롤 잠금은 `allowPinchZoom`으로 두 손가락 제스처를 통과시키고, 여기서도 `touch-action`을
 * 걸지 않는다.
 */
export default function Modal({ open, onClose, title, children, placement = 'center', tall = false, viewer = false }: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  placement?: 'center' | 'bottom'
  tall?: boolean
  viewer?: boolean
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
        <Dialog.Overlay className={`modal-backdrop-fade fixed inset-0 z-[999] ${viewer ? 'bg-black' : 'bg-black/40'}`} />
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
          className={viewer ? 'fixed inset-0 z-[1000] grid place-items-center bg-black text-white' : `modal modal-open pointer-events-none text-ink ${bottom ? 'modal-bottom sm:modal-middle' : ''}`}
        >
          {viewer ? <>
            <Dialog.Title className="sr-only">{title}</Dialog.Title>
            {children}
            <Dialog.Close asChild>
              {/* 사진 위에 떠 있으므로 배경을 반투명 검정으로 깐다 — 흰 사진 위에서도 보인다. */}
              <button type="button" aria-label="닫기" className="absolute right-[max(0.5rem,env(safe-area-inset-right))] top-[max(0.5rem,env(safe-area-inset-top))] grid size-11 place-items-center rounded-full bg-black/60 text-2xl leading-none text-white hover:bg-black/80">×</button>
            </Dialog.Close>
          </> : (
          <div className={`modal-box pointer-events-auto border border-line bg-surface shadow-lg ${
            !bottom ? 'overscroll-contain max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg'
              : tall ? 'flex h-dvh max-h-dvh flex-col overflow-hidden rounded-none p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:h-[85dvh] sm:max-h-[85dvh] sm:max-w-2xl sm:rounded-2xl'
                : 'overscroll-contain max-h-[85dvh] pb-[max(1.5rem,env(safe-area-inset-bottom))]'}`}>
            <div className={`mb-4 flex items-center justify-between gap-4 ${tall ? 'shrink-0' : ''}`}>
              {/* 풀스크린 시트는 그 자체가 화면이라 제목이 `h1`이다. 가운데 모달은 자기 화면에
                  이미 `h1`이 있으므로 `h2`로 남는다 — 한 문서에 `h1`이 둘이면 안 된다. */}
              <Dialog.Title asChild>
                {tall ? <h1 className="text-xl font-extrabold">{title}</h1> : <h2 className="text-xl font-extrabold">{title}</h2>}
              </Dialog.Title>
              <Dialog.Close asChild>
                <Button variant="secondary" aria-label="닫기">×</Button>
              </Dialog.Close>
            </div>
            {/* 스크롤은 이 안에서 일어난다 — `overscroll-contain`도 여기 붙어야 시트 끝에서
                뒤 페이지가 따라 움직이지 않는다. */}
            {/* `scroll-mb-*` — 본문 아래에 고정 버튼바가 있으므로, 탭으로 옮겨 온 입력을
                브라우저가 바로 그 바 뒤에 붙여 놓지 않게 아래 여백을 준다. */}
            {tall ? <div className="-mx-4 flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 [&_input]:scroll-mb-24 [&_select]:scroll-mb-24 [&_textarea]:scroll-mb-24">{children}</div> : children}
          </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
