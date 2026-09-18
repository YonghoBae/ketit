import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import { ApiError } from '../api/client'
import { chatWorkspace } from '../features/chat/workspace'
import { ChatError } from '../features/chat/ChatFeedback'
import { useProfileResource } from '../features/profile/useProfileResource'
import { LoadingState } from '../features/common/AsyncState'
import Button from '../features/common/Button'
import { EmptyNote } from '../features/my/ui'

function relativeTime(value: string) {
  const date = new Date(value)
  const today = new Date()
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
  return date.toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })
}
export default function ChatListPage() {
  const { token } = useAuth()
  return <Rooms key={token} token={token} />
}
function Rooms({ token }: { token: string | null }) {
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined])
  const cursor = cursors.at(-1)
  const request = useCallback(async () => {
    if (!token) throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.')
    const page = await chatWorkspace.rooms(token, cursor)
    if (page.hasNext && (!page.nextCursor || cursors.includes(page.nextCursor))) throw new Error('채팅방 페이지 정보를 확인할 수 없습니다.')
    return page
  }, [token, cursor, cursors])
  const { data, loading, error, reload } = useProfileResource(`${token}:${cursor}`, request)
  return <div className="grid w-full gap-4"><h1 className="sr-only">주문 채팅</h1>
    <div><h2 className="text-lg font-extrabold text-ink">거래 채팅</h2><p className="mt-1 text-sm text-ink-secondary">결제가 완료된 주문의 전달 방법과 진행 상황을 확인하세요.</p></div>
    {loading && <LoadingState />}{!!error && <ChatError error={error} retry={() => { setCursors([undefined]); void reload() }} />}
    {data && !data.items.length && <EmptyNote>결제한 주문의 채팅방이 없습니다.</EmptyNote>}
    <ul className="grid gap-2">{data?.items.map(room => <li key={room.roomId}><Link to={`/chat/${room.roomId}`} className="grid min-h-24 grid-cols-[3.25rem_minmax(0,1fr)_auto] gap-x-3 rounded-lg border border-line bg-surface p-3 transition-colors hover:bg-soft">
      <span aria-hidden="true" className="row-span-2 grid size-[3.25rem] place-items-center rounded-md bg-green-soft text-lg font-extrabold text-brand-green">{room.myRole === 'BUYER' ? '구' : '판'}</span>
      <span className="min-w-0"><strong className="block truncate text-sm text-ink">{room.listingTitleSummary}</strong><span className="mt-0.5 block text-xs text-ink-secondary">{room.counterpartNickname} · {room.myRole === 'BUYER' ? '구매' : '판매'} 거래</span></span>
      <span className="text-xs text-ink-secondary">{room.lastMessage ? relativeTime(room.lastMessage.createdAt) : ''}</span>
      <span className="col-start-2 min-w-0 truncate text-sm text-ink-secondary">{room.lastMessage?.preview ?? '대화를 시작해 전달 방법을 확인하세요.'}</span>
      {room.unreadCount > 0 && <span aria-label={`읽지 않은 메시지 ${room.unreadCount}건`} className="grid min-w-5 place-items-center rounded-pill bg-green-deep px-1.5 text-xs font-bold text-white">{room.unreadCount > 99 ? '99+' : room.unreadCount}</span>}
    </Link></li>)}</ul>
    <nav aria-label="채팅방 페이지" className="flex flex-wrap gap-3"><Button variant="secondary" disabled={loading || cursors.length === 1} onClick={() => setCursors(old => old.slice(0, -1))}>이전 페이지</Button><Button variant="secondary" disabled={loading || !data?.hasNext} onClick={() => { if (data?.nextCursor) setCursors(old => [...old, data.nextCursor!]) }}>다음 페이지</Button></nav>
  </div>
}
