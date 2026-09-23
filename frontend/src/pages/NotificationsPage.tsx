import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { accountApi, type NotificationCategory, type NotificationItem } from '../api/account'
import { useAuth } from '../auth/AuthProvider'
import Button from '../features/common/Button'
import { buttonClass } from '../features/common/buttonStyles'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import { EmptyNote } from '../features/my/ui'
import { noticeAt } from '../features/common/datetime'
import Modal from '../features/common/Modal'
import { useUnreadNotifications } from '../features/notifications/unreadNotificationsContext'

function destination(item: NotificationItem): string | null {
  if (!item.refId) return null
  if (item.type === 'CHAT_MESSAGE_RECEIVED') return `/chat/${item.refId}`
  if (item.type.startsWith('AUTO_PURCHASE_') || item.type === 'AGENT_EXPIRED') return '/agents'
  if (['PURCHASE_DONE', 'SALE_DONE', 'ORDER_TICKET_SENT', 'ORDER_SELLER_CANCELLED', 'ORDER_CONFIRMED', 'SETTLEMENT_PAID', 'REFUND_COMPLETED', 'PENALTY_COMPENSATION'].includes(item.type)) return `/trade/${item.refId}`
  return null
}

export default function NotificationsPage() {
  const { token } = useAuth()
  const { setUnreadCount: setHeaderUnreadCount } = useUnreadNotifications()
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [category, setCategory] = useState<NotificationCategory>('ALL')
  const [items, setItems] = useState<NotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [unreadTransactionCount, setUnreadTransactionCount] = useState(0)
  const [unreadChatCount, setUnreadChatCount] = useState(0)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasNext, setHasNext] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [readingId, setReadingId] = useState<number | null>(null)
  const [readingAll, setReadingAll] = useState(false)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [pendingDelete, setPendingDelete] = useState<NotificationItem | null>(null)

  const load = useCallback(async (cursor?: string) => {
    if (!token) return
    if (cursor) setLoadingMore(true)
    else setLoading(true)
    setError(null)
    try {
      const page = await accountApi.notifications(token, { unreadOnly, category, cursor, limit: 20 })
      setItems((current) => cursor ? [...current, ...page.items] : page.items)
      setUnreadCount(page.unreadCount)
      setUnreadTransactionCount(page.unreadTransactionCount)
      setUnreadChatCount(page.unreadChatCount)
      setHeaderUnreadCount(page.unreadCount)
      setNextCursor(page.nextCursor)
      setHasNext(page.hasNext)
    } catch (cause) {
      setError(cause)
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [token, unreadOnly, category, setHeaderUnreadCount])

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
      if (item.type === 'CHAT_MESSAGE_RECEIVED') setUnreadChatCount((count) => Math.max(0, count - 1))
      else setUnreadTransactionCount((count) => Math.max(0, count - 1))
      setItems((current) => unreadOnly
        ? current.filter((candidate) => candidate.id !== item.id)
        : current.map((candidate) => candidate.id === item.id ? { ...candidate, readAt: result.readAt } : candidate))
    } catch (cause) {
      setError(cause)
    } finally {
      setReadingId(null)
    }
  }

  async function markAllRead() {
    if (!token || unreadCount === 0) return
    setReadingAll(true)
    setError(null)
    try {
      const result = await accountApi.readAllNotifications(token)
      setUnreadCount(result.unreadCount)
      setHeaderUnreadCount(result.unreadCount)
      setUnreadChatCount(0)
      setUnreadTransactionCount(0)
      setItems((current) => unreadOnly ? [] : current.map((item) => item.readAt
        ? item
        : { ...item, readAt: new Date().toISOString() }))
    } catch (cause) {
      setError(cause)
    } finally {
      setReadingAll(false)
    }
  }

  async function deleteNotification() {
    if (!token || !pendingDelete) return
    const id = pendingDelete.id
    setDeletingId(id)
    setError(null)
    try {
      const result = await accountApi.deleteNotification(token, id)
      setUnreadCount(result.unreadCount)
      setHeaderUnreadCount(result.unreadCount)
      if (!pendingDelete.readAt) {
        if (pendingDelete.type === 'CHAT_MESSAGE_RECEIVED') setUnreadChatCount((count) => Math.max(0, count - 1))
        else setUnreadTransactionCount((count) => Math.max(0, count - 1))
      }
      setItems((current) => current.filter((item) => item.id !== id))
      setPendingDelete(null)
    } catch (cause) {
      setError(cause)
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-3">
        <div className="flex items-center justify-between gap-3"><h1 className="sr-only">알림</h1><p className="text-sm text-ink-secondary">안 읽은 알림 {unreadCount}개</p><div className="flex items-center gap-3">{unreadCount > 0 && <button type="button" disabled={readingAll} onClick={() => void markAllRead()} className="min-h-11 px-1 text-sm font-bold text-green-deep">{readingAll ? '처리 중…' : '모두 읽음'}</button>}<button type="button" aria-pressed={unreadOnly} onClick={() => setUnreadOnly((value) => !value)} className={`min-h-10 rounded-sm px-3 text-sm font-bold ${unreadOnly ? 'bg-green-soft text-green-deep' : 'bg-soft text-ink-secondary'}`}>안 읽음만</button></div></div>
        <div role="group" aria-label="알림 종류" className="grid grid-cols-3 rounded-md bg-soft p-1">
          {[
            { value: 'ALL' as const, label: '전체', count: unreadCount },
            { value: 'TRANSACTION' as const, label: '거래', count: unreadTransactionCount },
            { value: 'CHAT' as const, label: '채팅', count: unreadChatCount },
          ].map((option) => <button key={option.value} type="button" aria-pressed={category === option.value} onClick={() => setCategory(option.value)} className={`min-h-11 rounded-sm px-3 text-sm font-bold ${category === option.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-secondary'}`}>{option.label}{option.count > 0 ? ` ${option.count}` : ''}</button>)}
        </div>
      </div>
      {error !== null && <ErrorState error={error} action={<Button onClick={() => void load()}>다시 불러오기</Button>} />}
      {loading ? <LoadingState message="알림을 불러오는 중이에요." /> : error !== null && items.length === 0 ? null : items.length === 0 ? (
        <EmptyNote hint={unreadOnly ? '새 알림이 오면 여기에 표시됩니다.' : category === 'CHAT' ? '새 메시지가 오면 이곳에서 알려드려요.' : '거래와 자동구매 소식을 이곳에서 알려드려요.'}>{unreadOnly ? '안 읽은 알림이 없습니다' : category === 'CHAT' ? '채팅 알림이 없습니다' : '받은 알림이 없습니다'}</EmptyNote>
      ) : (
        <ul className="grid gap-3">{items.map((item) => {
          const to = destination(item)
          return <li key={item.id} className={`rounded-md border p-4 ${item.readAt ? 'border-line bg-surface' : 'border-green-line bg-green-soft'}`}><article className="grid gap-2"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="flex items-center gap-2">{!item.readAt && <span className="size-2 shrink-0 rounded-full bg-green" aria-label="안 읽음" />}<h2 className="font-bold text-ink">{item.title}</h2></div><p className="mt-1 text-sm leading-6 text-ink-secondary">{item.body}</p></div><time className="shrink-0 text-xs text-ink-secondary" dateTime={item.createdAt}>{noticeAt(item.createdAt)}</time></div><div className="flex flex-wrap justify-end gap-2"><Button variant="secondary" disabled={deletingId === item.id} onClick={() => setPendingDelete(item)}>삭제</Button>{!item.readAt && <Button variant="secondary" disabled={readingId === item.id} onClick={() => void markRead(item)}>{readingId === item.id ? '처리 중…' : '읽음 처리'}</Button>}{to && <Link className={buttonClass('secondary')} to={to} onClick={() => void markRead(item)}>관련 내용 보기</Link>}</div></article></li>
        })}</ul>
      )}
      {hasNext && <Button variant="secondary" disabled={loadingMore} onClick={() => nextCursor && void load(nextCursor)}>{loadingMore ? '불러오는 중…' : '알림 더 보기'}</Button>}
      <p className="text-center text-xs text-ink-secondary">삭제한 알림은 내 알림함에서 숨겨지며 되돌릴 수 없습니다.</p>
      <Modal open={pendingDelete !== null} onClose={() => { if (deletingId === null) setPendingDelete(null) }} title="알림을 삭제할까요?" placement="bottom">
        <p className="text-sm leading-6 text-ink-secondary">삭제한 알림은 내 알림함에서 숨겨지며 다시 확인할 수 없습니다.</p>
        <div className="mt-5 grid grid-cols-2 gap-2"><Button variant="secondary" disabled={deletingId !== null} onClick={() => setPendingDelete(null)}>취소</Button><Button variant="danger" busy={deletingId !== null} onClick={() => void deleteNotification()}>삭제</Button></div>
      </Modal>
    </div>
  )
}
