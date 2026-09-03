import { useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import { useBackBarTitle } from '../AppShell/backBarTitle'
import { LoadingState } from '../features/common/AsyncState'
import Button from '../features/common/Button'
import { ChatError, ChatPreviewNotice } from '../features/chat/ChatFeedback'
import MessageList from '../features/chat/MessageList'
import OrderChatComposer from '../features/chat/OrderChatComposer'
import { useOrderChat } from '../features/chat/useOrderChat'

export default function ChatRoomPage() {
  const { threadId } = useParams()
  const { token } = useAuth()
  return <Room key={`${token}:${threadId}`} roomId={Number(threadId)} token={token} />
}
function Room({ roomId, token }: { roomId: number; token: string | null }) {
  const chat = useOrderChat(token, roomId)
  const { read } = chat
  const latest = useRef<HTMLDivElement>(null)
  const latestId = Math.max(0, ...chat.messages.map(message => message.messageId))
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
  const labels = { connecting: '실시간 연결 중', connected: '실시간 연결됨', disconnected: '연결이 끊겼습니다. 재연결 중입니다.', failed: '실시간 연결 실패', preview: '예시 대화' }
  return <div className="mx-auto grid w-full min-w-0 max-w-3xl gap-4">
    <h1 className="text-xl font-extrabold">주문 채팅</h1><ChatPreviewNotice />
    {chat.loading && <LoadingState />}
    {!!chat.error && <ChatError error={chat.error} retry={chat.reload} />}
    {!chat.loading && !chat.error && chat.room && token && <>
      <section className="grid gap-2 rounded-md border border-line bg-surface p-4"><h2 className="font-bold">{chat.room.counterpartNickname} · {chat.room.myRole === 'BUYER' ? '구매자' : '판매자'}로 참여</h2><p>주문 #{chat.room.orderId}</p><div className="flex flex-wrap gap-4"><Link className="inline-flex min-h-11 items-center underline" to={`/trade/${chat.room.orderId}`}>주문 상세</Link><Link className="inline-flex min-h-11 items-center underline" to="/chat">다른 주문 채팅</Link></div></section>
      <p role="status">{labels[chat.connection]}{chat.recovering && ' · 누락된 메시지 확인 중'}</p>
      {chat.connection === 'failed' && <Button variant="secondary" onClick={chat.reconnect}>실시간 다시 연결</Button>}
      <Button variant="secondary" disabled={chat.recovering} onClick={() => void chat.recover()}>최신 메시지 조회</Button>
      {!!chat.recoveryError && <ChatError error={chat.recoveryError} retry={() => void chat.recover()} />}
      {chat.nextCursor && <Button variant="secondary" busy={chat.olderBusy} onClick={() => void chat.older()}>이전 메시지 불러오기</Button>}
      {!!chat.pageError && <ChatError error={chat.pageError} retry={() => void chat.older()} />}
      <MessageList messages={chat.messages} myId={chat.room.myRole === 'BUYER' ? chat.room.buyerId : chat.room.sellerId} token={token} />
      <div ref={latest} className="min-h-px" aria-label="최신 메시지 위치" />
      {!!chat.readError && <><p className="text-sm">읽음 처리에 실패했습니다. 대화는 계속할 수 있습니다.</p><Button variant="secondary" onClick={() => void chat.read(latestId, true)}>읽음 다시 처리</Button></>}
      <OrderChatComposer token={token} roomId={roomId} onSent={chat.sent} onAccessError={chat.failAccess} />
    </>}
  </div>
}
