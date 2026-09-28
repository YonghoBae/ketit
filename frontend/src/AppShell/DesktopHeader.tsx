import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import Brand from './Brand'
import Button from '../features/common/Button'
import { buttonClass } from '../features/common/buttonStyles'
import TextField from '../features/common/TextField'
import LogoutConfirmModal from '../features/common/LogoutConfirmModal'
import { PlusIcon, UserIcon } from './icons'
import NotificationBell from './NotificationBell'
import { notificationLabel } from './notificationBellLabel'
import { useUnreadNotifications } from '../features/notifications/unreadNotificationsContext'
import { isNavActive } from './navActive'
import { useAuth } from '../auth/AuthProvider'

const links = [
  { to: '/', label: '마켓' },
  { to: '/lastcall?view=calendar', label: '임박 공연 달력' },
  { to: '/search', label: '티켓 검색' },
  { to: '/agents', label: '자동구매' },
  { to: '/chat', label: '채팅' },
]

const iconButton = 'grid size-11 place-items-center rounded-full text-ink hover:bg-soft'

export default function DesktopHeader() {
  const location = useLocation()
  const { pathname } = location
  const navigate = useNavigate()
  const { token, role, logout } = useAuth()
  const { unreadCount } = useUnreadNotifications()
  const [query, setQuery] = useState('')
  const composing = useRef(false)
  /** 로그아웃은 MY 홈과 같은 확인을 한 번 더 받는다. 바로 옆 MY 링크를 누르려다 잘못 눌리기 쉽다. */
  const [confirmingLogout, setConfirmingLogout] = useState(false)
  const signOut = async () => {
    const request = logout()
    navigate('/', { replace: true })
    await request
  }

  return (
    <header aria-label="데스크톱 헤더" className="hidden border-b border-line bg-surface md:block">
      <div className="mx-auto flex h-[76px] max-w-[1200px] items-center gap-5 px-6">
        <Brand />
        <nav aria-label="주요 메뉴" className="flex shrink-0 items-center gap-5 self-stretch">
          {links.map((link) => {
            const active = isNavActive(link.to, pathname)
            return (
              <Link
                key={link.to}
                to={link.to}
                aria-current={active ? 'page' : undefined}
                className={`relative flex items-center text-sm font-medium after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-brand-green after:transition-transform ${active ? 'text-brand-green after:scale-x-100' : 'text-ink-secondary after:scale-x-0 hover:text-ink'}`}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>
        <form role="search" aria-label="헤더 티켓 검색" className="ml-auto hidden w-[300px] min-w-0 items-end gap-2 xl:flex" onSubmit={(event) => { event.preventDefault(); if (!composing.current) navigate(`/search${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`) }}>
          <div className="min-w-0 [&_label]:sr-only"><TextField label="공연명으로 검색" type="search" value={query} maxLength={200} onChange={(event) => setQuery(event.target.value)} onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }} onKeyDown={(event) => { if (event.key === 'Enter' && (composing.current || event.nativeEvent.isComposing)) event.preventDefault() }} placeholder="공연명으로 검색" /></div>
          <Button type="submit" variant="secondary">검색</Button>
        </form>
        <div className="ml-auto flex items-center gap-2">
          <Link
            to="/sell"
            className={buttonClass()}
          >
            <PlusIcon className="size-3 stroke-[2.5]" />
            판매
          </Link>
          <Link to="/notifications" aria-label={notificationLabel(unreadCount)} className={iconButton}>
            <NotificationBell />
          </Link>
          {token ? <>
            {/* 관리자만 본다. 관리자 헤더의 `사용자 서비스 보기`와 같은 자리라 두 화면을 한 곳에서 오간다.
                숨기는 것은 편의일 뿐이고 권한은 서버와 `AdminGate`가 따로 본다. */}
            {role === 'ADMIN' && (
              <Link to="/admin/disputes" className="flex min-h-11 items-center px-3 py-2 text-xs font-semibold text-ink-secondary hover:text-ink">운영 관리</Link>
            )}
            <Link
              to="/my"
              aria-current={isNavActive('/my', pathname) ? 'page' : undefined}
              className={`flex min-h-11 items-center gap-1.5 rounded-pill px-3 py-2 text-xs font-semibold ${
                isNavActive('/my', pathname) ? 'text-brand-green' : 'text-ink-secondary'
              }`}
            >
              <UserIcon className="size-4" />
              MY
            </Link>
            <button type="button" className="min-h-11 px-2 text-xs font-semibold text-ink-secondary" onClick={() => setConfirmingLogout(true)}>로그아웃</button>
            <LogoutConfirmModal open={confirmingLogout} onCancel={() => setConfirmingLogout(false)} onConfirm={() => { setConfirmingLogout(false); void signOut() }} />
          </> : (
            <Link to="/login" state={{ from: `${pathname}${location.search}` }} className="flex min-h-11 items-center gap-1.5 px-2 text-xs font-semibold text-ink-secondary">
              <UserIcon className="size-4" /> 로그인
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
