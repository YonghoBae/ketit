import type { ReactNode } from 'react'
import { BoltIcon, HomeIcon, MessageIcon, PlusIcon, UserIcon } from './icons'

/**
 * `label`은 탭에 보이는 글자, `name`은 보조기술이 읽는 이름이다. `name`은 `label`로 시작해야
 * 한다(WCAG 2.5.3 label-in-name) — 음성 제어 사용자가 보이는 글자를 말해 누를 수 있게.
 */
export const tabs: { to: string; label: string; name?: string; mark: () => ReactNode }[] = [
  { to: '/', label: '홈', mark: () => <HomeIcon /> },
  { to: '/agents', label: '자동구매', mark: () => <BoltIcon /> },
  { to: '/sell', label: '판매', mark: () => <PlusIcon /> },
  { to: '/chat', label: '채팅', mark: () => <MessageIcon /> },
  { to: '/my', label: '마이', name: '마이페이지', mark: () => <UserIcon /> },
]
