import { createContext, useContext, useEffect } from 'react'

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
