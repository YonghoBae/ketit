import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import { useBackBarTitle } from '../AppShell/backBarTitle'
import { LoadingState } from '../features/common/AsyncState'
import Button from '../features/common/Button'
import { ChatError } from '../features/chat/ChatFeedback'
import MessageList from '../features/chat/MessageList'
import OrderChatComposer from '../features/chat/OrderChatComposer'
import { useOrderChat } from '../features/chat/useOrderChat'
import { catalogApi } from '../api/catalog'
import { listingApi } from '../api/commerce'
import { USE_MOCK_API } from '../config/runtime'
import type { ListingDetail, PerformanceDetail } from '../api/types'

export default function ChatRoomPage() {
  const { threadId } = useParams()
  const { token } = useAuth()
  return <Room key={`${token}:${threadId}`} roomId={Number(threadId)} token={token} />
}
function Room({ roomId, token }: { roomId: number; token: string | null }) {
  const chat = useOrderChat(token, roomId)
  const { read, older, nextCursor, olderBusy } = chat
  const latest = useRef<HTMLDivElement>(null)
  const latestId = Math.max(0, ...chat.messages.map(message => message.messageId))
  const previousScrollY = useRef(0)
  const listingId = chat.room?.listingId
  const [listing, setListing] = useState<ListingDetail | null>(null)
  const [performance, setPerformance] = useState<PerformanceDetail | null>(null)
  useBackBarTitle(chat.room?.counterpartNickname ?? '채팅방')
  useEffect(() => {
    const node = latest.current
    if (!node || !latestId || !('IntersectionObserver' in window)) return
    let visible = false
    const mark = () => { if (visible) void read(latestId) }
    const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; mark() })
    observer.observe(node)
    document.addEventListener('visibilitychange', mark)
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', mark) }
  }, [latestId, read, chat.loading, chat.error])
  useEffect(() => {
    if (!listingId || USE_MOCK_API) return
    let active = true
    listingApi.detail(listingId, token).then(async value => {
      if (!active) return
      setListing(value)
      const show = await catalogApi.performance(value.performanceId)
      if (active) setPerformance(show)
    }).catch(() => {})
    return () => { active = false }
  }, [listingId, token])
  useEffect(() => {
    previousScrollY.current = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      if (y < previousScrollY.current && y < 96 && nextCursor && !olderBusy) {
        const before = document.documentElement.scrollHeight
        void older().then(() => requestAnimationFrame(() => {
          const addedHeight = document.documentElement.scrollHeight - before
          if (addedHeight > 0) window.scrollBy({ top: addedHeight })
        }))
      }
      previousScrollY.current = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [nextCursor, olderBusy, older])
  const total = chat.room ? chat.room.unitPrice * chat.room.quantity : 0
  return <div className="mx-auto grid w-full min-w-0 gap-3">
    <h1 className="sr-only">주문 채팅</h1>
    {chat.loading && <LoadingState />}
    {!!chat.error && <ChatError error={chat.error} retry={chat.reload} />}
    {!chat.loading && !chat.error && chat.room && token && <>
      <section className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-line bg-surface p-3">
        {performance?.posterUrl ? <img src={performance.posterUrl} alt="" className="aspect-[2/3] h-[4.5rem] w-14 rounded-sm object-cover" /> : <span aria-hidden="true" className="grid h-[4.5rem] w-14 place-items-center rounded-sm bg-green-soft text-lg font-extrabold text-brand-green">K</span>}
        <div className="min-w-0"><h2 className="truncate font-extrabold text-ink">{performance?.title ?? '공연 티켓 거래'}</h2><p className="mt-1 truncate text-xs text-ink-secondary">{listing ? `${new Date(listing.sessionStartsAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · ${listing.seatGrade}${listing.zone ? ` ${listing.zone}` : ''}${listing.rowNo ? ` ${listing.rowNo}열` : ''} · ${listing.quantity}매` : `${chat.room.quantity}매 · 안전결제 완료`}</p><div className="mt-1 flex items-center gap-2 text-xs font-bold"><Link to={`/users/${chat.room.myRole === 'BUYER' ? chat.room.sellerId : chat.room.buyerId}`} className="inline-flex min-h-7 items-center text-brand-green">{chat.room.counterpartNickname} 프로필 ›</Link>{chat.room.myRole === 'BUYER' && <><span className="text-line">·</span><Link to={`/trade/${chat.room.orderId}/dispute`} className="inline-flex min-h-7 items-center text-ink-secondary">거래 문제 신고</Link></>}</div></div>
        <Link aria-label="주문 상세" to={`/trade/${chat.room.orderId}`} className="text-right"><strong className="block text-base text-ink">{total.toLocaleString('ko-KR')}원</strong><span className="mt-1 inline-flex rounded-pill bg-green-soft px-2 py-1 text-xs font-bold text-brand-green">상세 ›</span></Link>
      </section>
      {chat.connection === 'failed' && <div className="flex items-center justify-between rounded-md bg-orange-soft px-3 py-2 text-xs"><span>연결이 불안정해요.</span><Button variant="secondary" onClick={chat.reconnect}>다시 시도</Button></div>}
      {!!chat.recoveryError && <ChatError error={chat.recoveryError} retry={() => void chat.recover()} />}
      {chat.olderBusy && <p role="status" className="py-2 text-center text-xs text-ink-secondary">이전 대화를 불러오는 중...</p>}
      {!!chat.pageError && <ChatError error={chat.pageError} retry={() => void chat.older()} />}
      <section className="-mx-4 min-h-[calc(100dvh-12rem)] bg-[#e8f5ec] px-4 pt-3 pb-[calc(7rem+env(safe-area-inset-bottom))] md:mx-0 md:min-h-[55dvh] md:rounded-lg md:pb-3" aria-label="대화 내용"><MessageList messages={chat.messages} myId={chat.room.myRole === 'BUYER' ? chat.room.buyerId : chat.room.sellerId} token={token} /><div ref={latest} className="min-h-px" aria-label="최신 메시지 위치" /></section>
      {!!chat.readError && <p className="text-center text-xs text-ink-secondary">읽음 상태를 동기화하지 못했어요. <button type="button" className="font-bold underline" onClick={() => void chat.read(latestId, true)}>재시도</button></p>}
      <OrderChatComposer token={token} roomId={roomId} onSent={chat.sent} onAccessError={chat.failAccess} />
    </>}
  </div>
}
