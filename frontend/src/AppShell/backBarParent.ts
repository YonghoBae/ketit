import { createContext, useContext, useEffect } from 'react'

/**
 * 백바 뒤로가 가는 상위 화면은 기본적으로 라우트 맵(`AppShell`의 `parent`)이 정한다. 주소만으로
 * 알 수 없는 화면만 이 훅으로 덮어쓴다 — 티켓 상세의 상위는 그 매물의 공연이고, 거래 진행의
 * 상위는 보는 사람이 구매자면 구매 관리, 판매자면 판매 관리다. 데이터가 오기 전에는 `null`을
 * 넘겨 라우트 맵 기본값을 쓴다. 언마운트되면 기본값으로 되돌아간다.
 */
export const BackBarParentContext = createContext<(parent: string | null) => void>(() => {})

export function useBackBarParent(parent: string | null) {
  const setParent = useContext(BackBarParentContext)
  useEffect(() => {
    setParent(parent)
    return () => setParent(null)
  }, [setParent, parent])
}
