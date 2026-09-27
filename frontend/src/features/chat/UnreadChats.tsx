import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { chatWorkspace } from './workspace'
import { UnreadChatsContext } from './unreadChatsContext'

async function unreadChatCount(token: string) {
  const seen = new Set<string>()
  let cursor: string | undefined
  let count = 0

  do {
    const page = await chatWorkspace.rooms(token, cursor)
    count += page.items.reduce((sum, room) => sum + room.unreadCount, 0)
    if (!page.hasNext) return count
    if (!page.nextCursor || seen.has(page.nextCursor)) throw new Error('채팅방 페이지 정보를 확인할 수 없습니다.')
    cursor = page.nextCursor
    seen.add(cursor)
  } while (cursor)

  return count
}

export function UnreadChatsProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth()
  const { pathname } = useLocation()
  const [state, setState] = useState<{ token: string | null; unreadCount: number }>({ token, unreadCount: 0 })
  const unreadCount = state.token === token ? state.unreadCount : 0

  const refresh = useCallback(async () => {
    if (!token) return
    try {
      setState({ token, unreadCount: await unreadChatCount(token) })
    } catch {
      // 채팅 배지 조회 실패가 화면 이동이나 기존 채팅 사용을 막아서는 안 된다.
    }
  }, [token])

  useEffect(() => {
    // effect 본문에서 즉시 상태 갱신 경로를 실행하지 않는다. 같은 틱의 연쇄 렌더를 피하고,
    // 경로가 다시 바뀌면 아직 시작하지 않은 조회도 취소한다.
    const initial = window.setTimeout(() => void refresh(), 0)
    return () => window.clearTimeout(initial)
  }, [pathname, refresh])

  useEffect(() => {
    if (!token) return
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh() }
    const poll = window.setInterval(() => void refresh(), 15_000)
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(poll)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh, token])

  const value = useMemo(() => ({ unreadCount, refresh }), [unreadCount, refresh])
  return <UnreadChatsContext.Provider value={value}>{children}</UnreadChatsContext.Provider>
}
