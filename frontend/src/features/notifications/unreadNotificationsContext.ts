import { createContext, useContext } from 'react'

export type UnreadNotificationsState = {
  unreadCount: number
  setUnreadCount(count: number): void
  refresh(): Promise<void>
}

export const UnreadNotificationsContext = createContext<UnreadNotificationsState>({
  unreadCount: 0,
  setUnreadCount: () => undefined,
  refresh: async () => undefined,
})

export function useUnreadNotifications() {
  return useContext(UnreadNotificationsContext)
}
