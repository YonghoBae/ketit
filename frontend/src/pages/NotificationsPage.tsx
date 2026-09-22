import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { accountApi, type NotificationItem } from '../api/account'
import { useAuth } from '../auth/AuthProvider'
import Button from '../features/common/Button'
import { buttonClass } from '../features/common/buttonStyles'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import { EmptyNote } from '../features/my/ui'
import { noticeAt } from '../features/common/datetime'
import { useUnreadNotifications } from '../features/notifications/UnreadNotifications'

function destination(item: NotificationItem): string | null {
  if (!item.refId) return null
  if (item.type.startsWith('AUTO_PURCHASE_') || item.type === 'AGENT_EXPIRED') return '/agents'
  if (['PURCHASE_DONE', 'ORDER_TICKET_SENT', 'ORDER_SELLER_CANCELLED', 'ORDER_CONFIRMED', 'SETTLEMENT_PAID', 'REFUND_COMPLETED', 'PENALTY_COMPENSATION'].includes(item.type)) return `/trade/${item.refId}`
  return null
}

export default function NotificationsPage() {
  const { token } = useAuth()
  const { setUnreadCount: setHeaderUnreadCount } = useUnreadNotifications()
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [items, setItems] = useState<NotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasNext, setHasNext] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [readingId, setReadingId] = useState<number | null>(null)

  const load = useCallback(async (cursor?: string) => {
    if (!token) return
    if (cursor) setLoadingMore(true)
    else setLoading(true)
    setError(null)
    try {
      const page = await accountApi.notifications(token, { unreadOnly, cursor, limit: 20 })
      setItems((current) => cursor ? [...current, ...page.items] : page.items)
      setUnreadCount(page.unreadCount)
      setHeaderUnreadCount(page.unreadCount)
      setNextCursor(page.nextCursor)
      setHasNext(page.hasNext)
    } catch (cause) {
      setError(cause)
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [token, unreadOnly, setHeaderUnreadCount])

  // eslint-disable-next-line react/set-state-in-effect
  useEffect(() => { void load() }, [load])

  async function markRead(item: NotificationItem) {
    if (!token || item.readAt) return
    setReadingId(item.id)
    setError(null)
    try {
      const result = await accountApi.readNotification(token, item.id)
      setUnreadCount(result.unreadCount)
      setHeaderUnreadCount(result.unreadCount)
      setItems((current) => unreadOnly
        ? current.filter((candidate) => candidate.id !== item.id)
        : current.map((candidate) => candidate.id === item.id ? { ...candidate, readAt: result.readAt } : candidate))
    } catch (cause) {
      setError(cause)
    } finally {
      setReadingId(null)
    }
  }

  return (
    <div className="grid gap-5">
      <div className="flex items-end justify-between gap-4">
        <div><h1 className="sr-only">알림</h1><p className="mt-1 text-sm text-ink-secondary">안 읽은 알림 {unreadCount}개</p></div>
        <div role="group" aria-label="알림 필터" className="flex rounded-md bg-soft p-1">
          {[{ value: false, label: '전체' }, { value: true, label: '안 읽음' }].map((option) => <button key={option.label} type="button" aria-pressed={unreadOnly === option.value} onClick={() => setUnreadOnly(option.value)} className={`min-h-[40px] rounded-sm px-3 text-sm font-bold ${unreadOnly === option.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-secondary'}`}>{option.label}</button>)}
        </div>
      </div>
      {error !== null && <ErrorState error={error} action={<Button onClick={() => void load()}>다시 불러오기</Button>} />}
      {loading ? <LoadingState message="알림을 불러오는 중이에요." /> : error !== null && items.length === 0 ? null : items.length === 0 ? (
        <EmptyNote hint={unreadOnly ? '새 알림이 오면 여기에 표시됩니다.' : '거래와 자동구매 소식을 이곳에서 알려드려요.'}>{unreadOnly ? '안 읽은 알림이 없습니다' : '받은 알림이 없습니다'}</EmptyNote>
      ) : (
        <ul className="grid gap-3">{items.map((item) => {
          const to = destination(item)
          return <li key={item.id} className={`rounded-md border p-4 ${item.readAt ? 'border-line bg-surface' : 'border-green-line bg-green-soft'}`}><article className="grid gap-2"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="flex items-center gap-2">{!item.readAt && <span className="size-2 shrink-0 rounded-full bg-green" aria-label="안 읽음" />}<h2 className="font-bold text-ink">{item.title}</h2></div><p className="mt-1 text-sm leading-6 text-ink-secondary">{item.body}</p></div><time className="shrink-0 text-xs text-ink-secondary" dateTime={item.createdAt}>{noticeAt(item.createdAt)}</time></div><div className="flex justify-end gap-2">{!item.readAt && <Button variant="secondary" disabled={readingId === item.id} onClick={() => void markRead(item)}>{readingId === item.id ? '처리 중…' : '읽음 처리'}</Button>}{to && <Link className={buttonClass('secondary')} to={to} onClick={() => void markRead(item)}>관련 내용 보기</Link>}</div></article></li>
        })}</ul>
      )}
      {hasNext && <Button variant="secondary" disabled={loadingMore} onClick={() => nextCursor && void load(nextCursor)}>{loadingMore ? '불러오는 중…' : '알림 더 보기'}</Button>}
      <p className="text-center text-xs text-ink-secondary">알림은 삭제하거나 읽지 않음으로 되돌릴 수 없습니다.</p>
    </div>
  )
}
