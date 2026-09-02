import { createContext, useContext, useEffect, useRef } from 'react'

/**
 * 백바 제목은 기본적으로 라우트 맵(`AppShell`)이 정한다. 한 라우트 안에서
 * 단계에 따라 제목이 달라지는 화면(예약구매 조건 설정 → 확정)만 이 훅으로
 * 덮어쓴다. 언마운트되면 라우트 맵 기본값으로 되돌아간다.
 */
export const BackBarTitleContext = createContext<(title: string | null) => void>(() => {})

export function useBackBarTitle(title: string | null) {
  const setTitle = useContext(BackBarTitleContext)
  useEffect(() => {
    setTitle(title)
    return () => setTitle(null)
  }, [setTitle, title])
}

/**
 * 백바 우측 액션이 상태를 바꿔야 할 때(관심 티켓 `편집`, 최근 본 `전체 삭제`,
 * 주소록 `+ 추가`) 쓰는 짝. 라우트 맵은 액션의 **표시**만 정하고, 핸들러는
 * 그 라우트의 페이지가 여기로 실어 보낸다 — AppShell이 화면별 동작을 알 필요가 없다.
 */
export type BackBarHandler = { onClick: () => void; pressed?: boolean }

export const BackBarActionContext = createContext<(action: BackBarHandler | null) => void>(
  () => {},
)

export function useBackBarAction(onClick: () => void, pressed?: boolean) {
  const setAction = useContext(BackBarActionContext)
  // 핸들러는 매 렌더 새 함수라 ref로 고정한다 — 안 그러면 등록이 루프를 돈다.
  const latest = useRef(onClick)
  useEffect(() => {
    latest.current = onClick
  })
  useEffect(() => {
    setAction({ pressed, onClick: () => latest.current() })
    return () => setAction(null)
  }, [setAction, pressed])
}
