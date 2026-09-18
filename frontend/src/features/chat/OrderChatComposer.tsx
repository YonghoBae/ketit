import { useRef, useState } from 'react'
import type { ChatMessage } from '../../api/chat'
import { ApiError } from '../../api/client'
import FileAttachment from '../common/FileAttachment'
import { attachmentPolicies } from '../common/attachmentPolicy'
import Button from '../common/Button'
import { chatWorkspace } from './workspace'
import { ChatError } from './ChatFeedback'
import useKeyboardInset from '../common/useKeyboardInset'

export default function OrderChatComposer({ token, roomId, onSent, onAccessError }: { token: string; roomId: number; onSent: (message: ChatMessage) => void; onAccessError: (error: unknown) => void }) {
  const [text, setText] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [pending, setPending] = useState<'text' | 'image' | null>(null)
  const lock = useRef(false)
  const [textError, setTextError] = useState<unknown>(null)
  const [imageError, setImageError] = useState<unknown>(null)
  const keyboardInset = useKeyboardInset()
  const send = async () => {
    const kind = files.length ? 'image' : 'text'
    if (lock.current || (kind === 'text' ? !text.trim() || text.length > 2000 : !files.length)) return
    lock.current = true; setPending(kind)
    if (kind === 'text') setTextError(null); else setImageError(null)
    try {
      const message = await (kind === 'text' ? chatWorkspace.sendText(token, roomId, text) : chatWorkspace.sendImages(token, roomId, files))
      if (message.roomId !== roomId || !message.messageId) throw new Error('전송 응답을 확인할 수 없습니다. 대화를 새로 조회한 뒤 확인해주세요.')
      onSent(message)
      if (kind === 'text') setText(''); else setFiles([])
    } catch (error) {
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) onAccessError(error)
      if (kind === 'text') setTextError(error); else setImageError(error)
    } finally { lock.current = false; setPending(null) }
  }
  return <section aria-label="메시지 작성" style={{ bottom: keyboardInset }} className="sticky z-20 grid min-w-0 gap-3 rounded-md border border-line bg-surface p-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:static">
    <form className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-2" onSubmit={e => { e.preventDefault(); void send() }}>
      <label htmlFor="order-chat-text" className="sr-only">메시지</label>
      <textarea id="order-chat-text" value={text} maxLength={2000} rows={2} disabled={!!pending || !!files.length} aria-describedby="chat-input-hint" onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send() } }} className="col-start-2 row-start-1 min-w-0 w-full resize-y rounded-md border border-line p-2 text-base [overflow-wrap:anywhere]" />
      <Button type="submit" className="col-start-3 row-start-1 px-3" aria-label="전송" disabled={!!pending || (!files.length && !text.trim())} busy={!!pending}>{pending ? '전송 중' : '전송'}</Button>
      <FileAttachment compact label="채팅 사진" value={files} onChange={next => { setFiles(next); setImageError(null) }} rules={attachmentPolicies.chat} busy={pending === 'image'} disabled={!!pending} hint="JPEG·PNG" />
      <p id="chat-input-hint" className="col-span-3 text-xs text-ink-secondary">{files.length ? '사진을 전송합니다. 작성한 글은 보관되며 사진을 빼거나 전송한 뒤 이어 쓸 수 있습니다.' : 'Enter 전송 · Shift+Enter 줄바꿈 · 최대 2,000자'}</p>
    </form>
    {!!textError && <><ChatError error={textError} /><p className="text-sm">입력은 보존됩니다. 전송 결과가 불명확하면 대화를 확인한 뒤 다시 전송해주세요.</p></>}
    {!!imageError && <><ChatError error={imageError} /><p className="text-sm">{imageError instanceof ApiError && ['IMAGE_TOO_LARGE', 'IMAGE_TYPE_NOT_ALLOWED', 'IMAGE_COUNT_EXCEEDED', 'PAYLOAD_TOO_LARGE'].includes(imageError.code) ? '사진 업로드가 거부되었습니다. 선택한 파일을 확인해주세요.' : '사진 전송 완료를 확인하지 못했습니다. 선택은 보존되며 대화를 확인한 뒤 다시 시도해주세요.'}</p></>}
  </section>
}
