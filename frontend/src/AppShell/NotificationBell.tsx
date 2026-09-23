import { BellIcon } from './icons'
import { useUnreadNotifications } from '../features/notifications/unreadNotificationsContext'

export default function NotificationBell() {
  const { unreadCount } = useUnreadNotifications()
  return (
    <span className="relative inline-grid" aria-hidden="true">
      <BellIcon />
      {unreadCount > 0 && <span className="absolute right-0 top-0 size-2.5 rounded-full border-2 border-surface bg-red-500" />}
    </span>
  )
}

