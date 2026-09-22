import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { notificationInboxWorkspace } from './workspace'

type UnreadNotificationsState = {
  unreadCount: number
  setUnreadCount(count: number): void
  refresh(): Promise<void>
}

const UnreadNotificationsContext = createContext<UnreadNotificationsState>({
  unreadCount: 0,
  setUnreadCount: () => undefined,
  refresh: async () => undefined,
})

export function UnreadNotificationsProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth()
  const [unreadCount, setUnreadCount] = useState(0)

  const refresh = useCallback(async () => {
    if (!token) {
      setUnreadCount(0)
      return
    }
    try {
      const page = await notificationInboxWorkspace.notifications(token, { unreadOnly: true, limit: 1 })
      setUnreadCount(page.unreadCount)
    } catch {
      // 헤더 상태 조회 실패가 화면 전체를 막아서는 안 된다. 알림함에서 상세 오류를 안내한다.
    }
  }, [token])

  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect
    void refresh()
    if (!token) return
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh() }
    const poll = window.setInterval(() => void refresh(), 30_000)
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

  const value = useMemo(() => ({ unreadCount, setUnreadCount, refresh }), [refresh, unreadCount])
  return <UnreadNotificationsContext.Provider value={value}>{children}</UnreadNotificationsContext.Provider>
}

export function useUnreadNotifications() {
  return useContext(UnreadNotificationsContext)
}

