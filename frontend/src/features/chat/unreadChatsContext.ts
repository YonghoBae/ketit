import { createContext, useContext } from 'react'

export type UnreadChatsState = {
  unreadCount: number
  refresh(): Promise<void>
}

export const UnreadChatsContext = createContext<UnreadChatsState>({
  unreadCount: 0,
  refresh: async () => undefined,
})

export function useUnreadChats() {
  return useContext(UnreadChatsContext)
}
