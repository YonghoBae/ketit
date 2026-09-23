import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { chatWorkspace } from './workspace'

type UnreadChatsState = {
  unreadCount: number
  refresh(): Promise<void>
}

const UnreadChatsContext = createContext<UnreadChatsState>({
  unreadCount: 0,
  refresh: async () => undefined,
})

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
  const [unreadCount, setUnreadCount] = useState(0)

  const refresh = useCallback(async () => {
    if (!token) {
      setUnreadCount(0)
      return
    }
    try {
      setUnreadCount(await unreadChatCount(token))
    } catch {
      // 채팅 배지 조회 실패가 화면 이동이나 기존 채팅 사용을 막아서는 안 된다.
    }
  }, [token])

  useEffect(() => {
    void refresh()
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

export function useUnreadChats() {
  return useContext(UnreadChatsContext)
}
