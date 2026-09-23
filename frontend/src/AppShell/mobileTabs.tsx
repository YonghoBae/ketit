import type { ReactNode } from 'react'
import { BoltIcon, HomeIcon, MessageIcon, PlusIcon, UserIcon } from './icons'

export const tabs: { to: string; label: string; mark: () => ReactNode }[] = [
  { to: '/', label: '홈', mark: () => <HomeIcon /> },
  { to: '/agents', label: '자동구매', mark: () => <BoltIcon /> },
  { to: '/sell', label: '판매', mark: () => <PlusIcon /> },
  { to: '/chat', label: '채팅', mark: () => <MessageIcon /> },
  { to: '/my', label: '마이페이지', mark: () => <UserIcon /> },
]
