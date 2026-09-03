import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import { ApiError } from '../api/client'
import { chatWorkspace } from '../features/chat/workspace'
import { ChatError, ChatPreviewNotice } from '../features/chat/ChatFeedback'
import { useProfileResource } from '../features/profile/useProfileResource'
import { LoadingState } from '../features/common/AsyncState'
import Button from '../features/common/Button'
import { EmptyNote } from '../features/my/ui'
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
  return <div className="mx-auto grid w-full max-w-3xl gap-4"><h1 className="text-2xl font-extrabold">주문 채팅</h1><ChatPreviewNotice />
    {loading && <LoadingState />}{!!error && <ChatError error={error} retry={() => { setCursors([undefined]); void reload() }} />}
    {data && !data.items.length && <EmptyNote>결제한 주문의 채팅방이 없습니다.</EmptyNote>}
    <ul className="grid gap-3">{data?.items.map(room => <li key={room.roomId}><Link to={`/chat/${room.roomId}`} className="grid min-h-11 gap-2 rounded-md border border-line bg-surface p-4"><strong className="break-words">{room.listingTitleSummary}</strong><span>{room.counterpartNickname} · {room.myRole === 'BUYER' ? '구매' : '판매'}</span><span className="break-words text-sm">{room.lastMessage?.preview ?? '아직 메시지가 없습니다.'}</span>{room.unreadCount > 0 && <span>읽지 않은 메시지 {room.unreadCount}건</span>}</Link></li>)}</ul>
    <nav aria-label="채팅방 페이지" className="flex flex-wrap gap-3"><Button variant="secondary" disabled={loading || cursors.length === 1} onClick={() => setCursors(old => old.slice(0, -1))}>이전 페이지</Button><Button variant="secondary" disabled={loading || !data?.hasNext} onClick={() => { if (data?.nextCursor) setCursors(old => [...old, data.nextCursor!]) }}>다음 페이지</Button></nav>
  </div>
}
