import { useCallback, useEffect, useRef, useState } from 'react'
import type { AdminChat, AdminChatImage, AdminChatMessage, AdminDisputeApi } from './api'
import Button from '../common/Button'
import { AttachmentPreview } from '../common/FileAttachment'
import { EmptyNote } from '../my/ui'
import { AdminError, panel } from './shared'
import { recordAt } from '../common/datetime'

function ChatImage({ api, token, disputeId, image }: { api: AdminDisputeApi; token: string; disputeId: number; image: AdminChatImage }) {
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  async function load() {
    setBusy(true); setError(null)
    try { setFile(new File([await api.chatImage(token, disputeId, image.imageId)], image.originalName, { type: image.mimeType })) }
    catch (e) { setError(e) }
    finally { setBusy(false) }
  }
  return <div className="grid gap-2">
    {file && <AttachmentPreview file={file} />}
    <Button variant="secondary" busy={busy} onClick={() => void load()}>{busy ? '사진 조회 중' : file ? '사진 다시 조회' : '사진 확인'}</Button>
    {!!error && <AdminError error={error} retry={() => void load()} />}
  </div>
}

export default function ChatHistory({ api, token, disputeId }: { api: AdminDisputeApi; token: string; disputeId: number }) {
  const [chat, setChat] = useState<AdminChat | null>(null)
  const [messages, setMessages] = useState<AdminChatMessage[]>([])
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const live = useRef(true)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])
  const load = useCallback(async (cursor?: string) => {
    setBusy(true); setError(null)
    try {
      const next = await api.chat(token, disputeId, cursor)
      if (!live.current) return
      setChat(next)
      setMessages(current => cursor ? [...current, ...next.items] : next.items)
    } catch (e) { if (live.current) setError(e) }
    finally { if (live.current) setBusy(false) }
  }, [api, token, disputeId])
  useEffect(() => {
    const task = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(task)
  }, [load])
  return <section className={`${panel} grid gap-3`}>
    <div><h2 className="font-bold">거래 채팅</h2><p className="text-xs text-ink-secondary">분쟁 심사를 위한 읽기 전용 기록입니다. 조회해도 당사자의 읽음 상태는 바뀌지 않습니다.</p></div>
    {!!error && <AdminError error={error} retry={() => void load()} />}
    {!chat && !error ? <p className="text-sm text-ink-secondary">거래 채팅을 불러오는 중입니다.</p> : messages.length === 0 ? <EmptyNote>거래 채팅 내역이 없습니다.</EmptyNote> :
      <ol className="grid gap-3" aria-label="거래 채팅 내역">{[...messages].reverse().map(message => <li key={message.messageId} className={`max-w-[88%] rounded-md p-3 ${message.senderRole === 'BUYER' ? 'justify-self-start bg-soft' : 'justify-self-end bg-green-soft'}`}>
        <p className="text-xs font-bold">{message.senderRole === 'BUYER' ? '구매자' : '판매자'} · {message.senderNickname}</p>
        {message.text && <p className="mt-1 whitespace-pre-wrap break-all text-sm">{message.text}</p>}
        {message.images.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{message.images.map(image => <ChatImage key={image.imageId} api={api} token={token} disputeId={disputeId} image={image} />)}</div>}
        <p className="mt-1 text-[11px] text-ink-secondary">{recordAt(message.createdAt)}</p>
      </li>)}</ol>}
    {chat?.hasNext && chat.nextCursor && <Button variant="secondary" busy={busy} onClick={() => void load(chat.nextCursor!)}>{busy ? '이전 대화 조회 중' : '이전 대화 더 보기'}</Button>}
  </section>
}
