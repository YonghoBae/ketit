import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import { useBackBarTitle } from '../AppShell/backBarTitle'
import { LoadingState } from '../features/common/AsyncState'
import { formatSeoul } from '../features/common/datetime'
import { zoneLabel } from '../features/common/zoneLabel'
import PosterImage from '../features/common/PosterImage'
import Button from '../features/common/Button'
import { ChatError } from '../features/chat/ChatFeedback'
import MessageList from '../features/chat/MessageList'
import OrderChatComposer from '../features/chat/OrderChatComposer'
import { useOrderChat } from '../features/chat/useOrderChat'
import PushPrompt from '../features/notifications/PushPrompt'
import { closeDeviceNotifications } from '../features/notifications/deviceNotifications'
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
  const bottom = useRef<HTMLDivElement>(null)
  const nearBottom = useRef(true)
  const shownLatestId = useRef<number | null>(null)
  const shown = !chat.loading && !chat.error && !!chat.room && !!token
  const myId = chat.room ? (chat.room.myRole === 'BUYER' ? chat.room.buyerId : chat.room.sellerId) : 0
  const listingId = chat.room?.listingId
  const [listing, setListing] = useState<ListingDetail | null>(null)
  const [performance, setPerformance] = useState<PerformanceDetail | null>(null)
  // 과거를 읽는 중에 상대 메시지가 오면 따라 내려가지 않는 대신 입력창 위에 알약을 띄운다.
  // 스크린리더에는 상대 새 메시지를 한 줄로 알린다(맨 아래에 있어도 — 화면에 나타난 것만으로는 읽히지 않는다).
  const [unseen, setUnseen] = useState(false)
  const announcer = useRef<HTMLParagraphElement>(null)
  useBackBarTitle(chat.room?.counterpartNickname ?? '채팅방')
  // 방에 들어왔으면 이 방의 기기 알림은 읽은 것이다. 알림 센터에 남겨 두지 않는다.
  useEffect(() => { void closeDeviceNotifications(`/chat/${roomId}`) }, [roomId])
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
  // 채팅방은 최신 메시지에서 연다. ScrollRestoration은 이 라우트에 진입한 커밋에서 이미
  // rAF로 top 0(PUSH) 또는 저장 위치(POP)를 걸어 두었고, 첫 페이지는 비동기로 도착하므로
  // 여기서 건 rAF가 그보다 뒤에 돌아 최종 위치가 된다. 애니메이션은 두지 않는다.
  useEffect(() => {
    if (!shown) return
    const frame = requestAnimationFrame(() => { bottom.current?.scrollIntoView({ block: 'end', behavior: 'auto' }); nearBottom.current = true })
    return () => cancelAnimationFrame(frame)
  }, [shown])
  // 새 메시지가 도착하기 전의 위치로 판단해야 하므로 스크롤할 때마다 기록해 둔다.
  useEffect(() => {
    const update = () => {
      nearBottom.current = document.documentElement.scrollHeight - window.innerHeight - window.scrollY <= 120
      if (nearBottom.current) setUnseen(false)
    }
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])
  // 최신 ID가 커질 때만 따라 내려간다. 이전 페이지는 최신 ID를 바꾸지 않으므로 위 스크롤 보존과 겹치지 않는다.
  // 내가 보낸 메시지는 항상, 상대 메시지는 맨 아래 근처에 있을 때만 — 과거를 읽는 중이면 그대로 둔다.
  useLayoutEffect(() => {
    if (!shown) { shownLatestId.current = null; return }
    const previous = shownLatestId.current
    shownLatestId.current = latestId
    if (previous === null || latestId <= previous) return
    const newest = chat.messages.find(message => message.messageId === latestId)
    // 안내 문구는 화면 상태가 아니라 스크린리더로 내보내는 출력이라 렌더를 한 번 더 돌리지 않고 DOM에 바로 쓴다.
    if (newest && newest.senderId !== myId && announcer.current) announcer.current.textContent = `${chat.room?.counterpartNickname ?? '상대'}님의 새 메시지: ${newest.type === 'TEXT' ? (newest.text ?? '').replace(/\s+/g, ' ').slice(0, 80) : `사진 ${newest.images.length}장`}`
    if (newest?.senderId !== myId && !nearBottom.current) { setUnseen(true); return }
    toLatest()
  }, [shown, latestId, chat.messages, myId, chat.room?.counterpartNickname])
  function toLatest() {
    bottom.current?.scrollIntoView({ block: 'end', behavior: 'auto' })
    nearBottom.current = true
    setUnseen(false)
  }
  const total = chat.room ? chat.room.unitPrice * chat.room.quantity : 0
  return <div className="mx-auto grid w-full min-w-0 gap-3">
    <h1 className="sr-only">주문 채팅</h1>
    {chat.loading && <LoadingState />}
    {!!chat.error && <ChatError error={chat.error} retry={chat.reload} />}
    {!chat.loading && !chat.error && chat.room && token && <>
      {/* 원본 `.chat-product-bar` (getit.html 4220): 40px 썸네일 + 한 줄 요약 + 다크 CTA.
          목록용 카드(포스터 2:3 + 큰 가격)를 여기 두면 헤더가 대화보다 무거워진다.
          프로필·신고는 바 아래 미니 링크 줄로 내린다 — 둘 다 주문 상세에도 있다. */}
      <section aria-label="거래 정보" className="-mx-4 -mt-4 grid gap-1.5 border-b border-line bg-surface px-4 py-2.5 md:mx-0 md:mt-0 md:rounded-lg md:border">
        <div className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2.5">
          <PosterImage src={performance?.posterUrl} className="size-10 rounded-sm border border-line-subtle bg-soft object-cover" />
          <div className="min-w-0">
            <strong className="block truncate text-[13px] font-extrabold text-ink">{performance?.title ?? '공연 티켓 거래'}</strong>
            <p className="truncate text-[11px] text-ink-secondary">{listing ? `${formatSeoul(listing.sessionStartsAt, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · ${listing.seatGrade}${listing.zone ? ` ${zoneLabel(listing.zone)}` : ''}${listing.rowNo ? ` ${listing.rowNo}열` : ''} · ${chat.room.quantity}매 · ${total.toLocaleString('ko-KR')}원` : `${chat.room.quantity}매 · ${total.toLocaleString('ko-KR')}원 · 안전결제 완료`}</p>
          </div>
          <Link aria-label="주문 상세" to={`/trade/${chat.room.orderId}`} className="inline-flex min-h-11 items-center rounded-sm bg-ink px-3 text-[11px] font-extrabold text-surface shadow-sm">상세 ›</Link>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-bold">
          <Link to={`/users/${chat.room.myRole === 'BUYER' ? chat.room.sellerId : chat.room.buyerId}`} className="inline-flex min-h-11 items-center text-brand-green">{chat.room.counterpartNickname} 프로필 ›</Link>
          {chat.room.myRole === 'BUYER' && <><span className="text-line">·</span><Link to={`/trade/${chat.room.orderId}/dispute`} className="inline-flex min-h-11 items-center text-ink-secondary">거래 문제 신고</Link></>}
        </div>
      </section>
      {(chat.connection === 'disconnected' || chat.connection === 'failed') && <div className="flex min-h-11 items-center justify-between gap-2 rounded-md bg-orange-soft px-3 py-2 text-xs"><span role="status" aria-live="polite">{chat.connection === 'failed' ? '연결이 끊겼어요.' : '연결이 끊겼어요 · 다시 연결하는 중…'}</span>{chat.connection === 'failed' && <Button variant="secondary" onClick={chat.reconnect}>다시 시도</Button>}</div>}
      <PushPrompt token={token} />
      {!!chat.recoveryError && <ChatError error={chat.recoveryError} retry={() => void chat.recover()} />}
      {chat.olderBusy && <p role="status" className="py-2 text-center text-xs text-ink-secondary">이전 대화를 불러오는 중...</p>}
      {!!chat.pageError && <ChatError error={chat.pageError} retry={() => void chat.older()} />}
      <section className="-mx-4 min-h-[calc(100dvh-12rem)] px-4 pt-3 pb-[calc(11rem+env(safe-area-inset-bottom))] md:mx-0 md:min-h-[55dvh] md:rounded-lg md:pb-3" aria-label="대화 내용"><MessageList messages={chat.messages} myId={myId} token={token} /><div ref={latest} className="min-h-px" aria-label="최신 메시지 위치" /></section>
      {!!chat.readError && <p className="text-center text-xs text-ink-secondary">읽음 상태를 동기화하지 못했어요. <button type="button" className="font-bold underline" onClick={() => void chat.read(latestId, true)}>재시도</button></p>}
      <p ref={announcer} className="sr-only" role="status" aria-live="polite" />
      <OrderChatComposer token={token} roomId={roomId} onSent={chat.sent} onAccessError={chat.failAccess}>
        {unseen && <button type="button" onClick={toLatest} className="pointer-events-auto inline-flex min-h-11 items-center gap-1 rounded-pill bg-ink px-4 text-xs font-extrabold text-surface shadow-md">새 메시지 <span aria-hidden="true">↓</span></button>}
      </OrderChatComposer>
      {/* 모바일에서는 입력창이 fixed라 대화 영역의 하단 여백 끝이, 데스크톱에서는 입력창 아래가 문서 끝이다.
          이 지점을 화면 아래에 맞추면 두 배치 모두 최신 메시지가 입력창 바로 위에 온다. */}
      <div ref={bottom} aria-hidden="true" />
    </>}
  </div>
}
