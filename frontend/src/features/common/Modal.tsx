import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import Button from './Button'

/*
 * 뒤로 제스처 = 닫기. 열린 모달마다 history에 표식 항목을 하나 쌓고, 그 항목에서 뒤로
 * 나오는 `popstate`를 라우터보다 먼저 받아 맨 위 모달만 닫는다.
 *
 * - 표식은 지금의 `history.state`(react-router의 `usr`·`key`·`idx`)를 그대로 복사하고
 *   `idx`만 하나 올린다. 주소도 바꾸지 않는다. 라우터가 이 항목을 보게 되더라도(모달 안
 *   링크로 이동한 뒤 되돌아올 때) 같은 화면의 한 칸 뒤 항목으로 읽힌다. `idx`를 그대로 두면
 *   라우터가 delta 0을 계산하고, blocker가 걸린 화면에서는 `history.go(0)` — 새로고침 — 을
 *   부른다(react-router `router.js`의 blocker 분기).
 * - 표식을 벗어나는 `popstate`는 capture 단계에서 받아 `stopImmediatePropagation`으로
 *   라우터에 넘기지 않는다. 주소가 그대로라 라우터가 할 일이 없고, 넘기면 blocker와
 *   `ScrollRestoration`이 이 가짜 이동에 반응한다.
 * - 닫기 버튼·배경·Esc로 닫으면 쌓은 항목을 `history.back()`으로 되감는다. 단 지금 항목이
 *   내 표식일 때만이다 — 모달 안 링크로 라우트가 바뀌었으면 되감기가 그 이동을 취소해 버린다.
 */
const markerKey = 'ketitModal'
type HistoryEntry = { id: number; wanted: boolean; pushed: boolean; close: () => void }
const stack: HistoryEntry[] = []
let pendingBacks = 0
let nextId = 0
let listening = false

function markerOf(state: unknown) {
  return state && typeof state === 'object' ? (state as Record<string, unknown>)[markerKey] : undefined
}

function pushMarker(entry: HistoryEntry) {
  const current: unknown = window.history.state
  const base = current && typeof current === 'object' ? current as Record<string, unknown> : {}
  const idx = typeof base.idx === 'number' ? base.idx + 1 : base.idx
  window.history.pushState({ ...base, idx, [markerKey]: entry.id }, '')
  entry.pushed = true
}

function onPopState(event: PopStateEvent) {
  if (pendingBacks > 0) {
    // 우리가 부른 `history.back()`이 돌아온 것이다.
    pendingBacks -= 1
    event.stopImmediatePropagation()
    // 되감기가 끝나기 전에 새로 열린 모달은 표식을 여기서 쌓는다. 되감기가 진행 중일 때
    // `pushState`를 부르면 되감기가 새 표식을 지워 버린다.
    if (pendingBacks === 0) for (const entry of stack) if (!entry.pushed) pushMarker(entry)
    return
  }
  const top = stack.at(-1)
  if (!top?.pushed) return
  // 맨 위 표식에서 바로 아래 항목(아래 모달의 표식, 없으면 화면 자체)으로 나온 경우만 닫는다.
  // 그 밖의 이동(모달 안에서 라우트가 바뀐 뒤의 뒤로 등)은 라우터 몫이다.
  if (markerOf(event.state) !== stack.at(-2)?.id) return
  event.stopImmediatePropagation()
  stack.pop()
  top.pushed = false
  top.close()
  // 진행 중이라 `onClose`가 무시된 모달(결제 중 등)은 열린 채로 남는다. 방금 빠진 표식을
  // 다시 쌓아 다음 뒤로도 이 모달이 받게 한다.
  if (top.wanted) {
    stack.push(top)
    pushMarker(top)
  }
}

function acquire(entry: HistoryEntry) {
  if (!listening) {
    window.addEventListener('popstate', onPopState, { capture: true })
    listening = true
  }
  stack.push(entry)
  if (pendingBacks === 0) pushMarker(entry)
}

function release(entry: HistoryEntry) {
  const at = stack.indexOf(entry)
  if (at < 0) return
  stack.splice(at, 1)
  if (!entry.pushed) return
  entry.pushed = false
  // 아래 모달이 먼저 닫히면 그 표식은 위 표식 밑에 묻혀 있어 되감을 수 없다. 그대로 둔다.
  if (at !== stack.length) return
  // 되감기가 진행 중이면 `history.state`가 아직 옛 값이다. 그때는 우리 스택을 믿는다.
  if (pendingBacks === 0 && markerOf(window.history.state) !== entry.id) return
  pendingBacks += 1
  window.history.back()
}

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
 * <p>`footer`는 바텀시트 아래에 붙는 버튼 줄이다(검색 필터의 초기화·적용). 넘기면 시트가
 * 머리·본문·바닥 세 칸이 되고 **본문만 스크롤한다** — 버튼을 본문 끝에 두면 값이 많을 때
 * 끝까지 내려야 적용할 수 있었다(412×915 실측). 바닥 칸이 `safe-area-inset-bottom`을 진다.
 * 키보드는 `interactive-widget=resizes-content`가 `dvh`를 줄여 시트째 위로 올리므로 버튼 줄이
 * 키보드 뒤로 들어가지 않는다. 버튼 줄은 스크롤 칸 밖이라 본문 입력을 가리지도 않는다.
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
export default function Modal({ open, onClose, title, children, footer, placement = 'center', tall = false, viewer = false, historyEntry = true }: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /** 바텀시트(`placement="bottom"`, `tall` 아님) 아래에 고정할 버튼 줄. */
  footer?: ReactNode
  placement?: 'center' | 'bottom'
  tall?: boolean
  viewer?: boolean
  /** 열릴 때 history에 표식을 쌓아 뒤로 제스처가 이 모달을 닫게 한다. 모달이 이미 라우트
   *  한 칸인 경우(`SheetScreen`)와 라우터 이동 도중에 뜨는 확인창(`UnsavedChangesGuard`)은 끈다. */
  historyEntry?: boolean
}) {
  const bottom = placement === 'bottom'
  const pinned = bottom && !tall && footer !== undefined
  // 닫힌 뒤 포커스를 여는 버튼으로 돌려놓는다. Radix는 `Dialog.Trigger`를 쓸 때만 그 버튼을
  // 기억하는데 우리는 `open`을 밖에서 넘기므로, 열리는 순간 포커스가 어디 있었는지 직접
  // 붙잡는다. 이게 없으면 닫을 때 포커스가 `body`로 떨어져 키보드 사용자가 처음부터 다시
  // 탭을 눌러야 한다(실측).
  const opener = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (open && document.activeElement instanceof HTMLElement) opener.current = document.activeElement
  }, [open])

  const onCloseRef = useRef(onClose)
  useLayoutEffect(() => { onCloseRef.current = onClose })
  const entryRef = useRef<HistoryEntry | null>(null)
  // layout effect라 `flushSync` 안에서 닫힘이 커밋되면 정리까지 동기로 끝난다 — `popstate`
  // 처리기가 그 직후 `wanted`를 보고 표식을 되살릴지 정한다.
  useLayoutEffect(() => {
    if (!open || !historyEntry) return
    let entry = entryRef.current
    if (!entry) {
      entry = { id: ++nextId, wanted: true, pushed: false, close: () => flushSync(() => onCloseRef.current()) }
      entryRef.current = entry
      acquire(entry)
    }
    entry.wanted = true
    const current = entry
    return () => {
      current.wanted = false
      // StrictMode는 정리 직후 effect를 다시 돌린다. 한 틱 미뤄 그 사이 다시 열렸으면 둔다 —
      // 바로 되감으면 `back()`과 새 `pushState`가 엇갈린다.
      queueMicrotask(() => {
        if (current.wanted) return
        if (entryRef.current === current) entryRef.current = null
        release(current)
      })
    }
  }, [open, historyEntry])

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
                : pinned ? 'flex max-h-[85dvh] flex-col overflow-hidden pb-0'
                  : 'overscroll-contain max-h-[85dvh] pb-[max(1.5rem,env(safe-area-inset-bottom))]'}`}>
            <div className={`mb-4 flex items-center justify-between gap-4 ${tall || pinned ? 'shrink-0' : ''}`}>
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
            {tall ? <div className="-mx-4 flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 [&_input]:scroll-mb-24 [&_select]:scroll-mb-24 [&_textarea]:scroll-mb-24">{children}</div>
              : pinned ? <>
                {/* 가로 여백은 `modal-box`의 1.5rem을 음수로 걷어 냈다가 다시 준다 — 스크롤 칸이
                    가장자리까지 닿아야 칩의 포커스 테두리가 잘리지 않는다. */}
                <div className="-mx-6 min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-4">{children}</div>
                <div className="-mx-6 shrink-0 border-t border-line bg-surface px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>
              </> : children}
          </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
