import { useRef, useState } from 'react'
import type { ChatMessage } from '../../api/chat'
import { ApiError } from '../../api/client'
import FileAttachment from '../common/FileAttachment'
import { attachmentPolicies } from '../common/attachmentPolicy'
import Button from '../common/Button'
import { chatWorkspace } from './workspace'
import { ChatError } from './ChatFeedback'
import useKeyboardInset from '../common/useKeyboardInset'
import { limitText } from '../common/textLength'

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
      // 401은 방 권한이 아니라 로그인 만료다. 여기서 onAccessError로 올리면 대화가 통째로
      // 지워진다 — 아래 textError·imageError가 이미 사유를 보여 주고 입력도 보존한다.
      if (error instanceof ApiError && [403, 404].includes(error.status)) onAccessError(error)
      if (kind === 'text') setTextError(error); else setImageError(error)
    } finally { lock.current = false; setPending(null) }
  }
  // 전송 중에 입력창을 disabled·readOnly로 바꾸면 편집 불가 칸이 되어 Android(삼성 키보드 포함)가
  // 키보드를 내린다. 그래서 칸은 편집 가능하게 두고 pending 동안 onChange만 버린다.
  // 전송 버튼의 onMouseDown 기본 동작(포커스 이동)을 막아 탭해도 포커스가 입력창에 남는다 —
  // 터치 탭도 호환 mousedown을 거친다. 클릭·키보드 Tab/Enter·스크린리더 활성화는 그대로다.
  return <section aria-label="메시지 작성" style={{ bottom: keyboardInset }} className="fixed inset-x-0 z-30 mx-auto grid min-w-0 max-w-[1200px] gap-2 border-t border-line bg-surface px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:static md:mt-2 md:w-full md:border-0 md:bg-transparent md:px-0 md:py-3">
    <form className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-2" onSubmit={e => { e.preventDefault(); void send() }}>
      <label htmlFor="order-chat-text" className="sr-only">메시지</label>
      <textarea id="order-chat-text" placeholder="메시지를 입력하세요" value={text} maxLength={2000} rows={1} enterKeyHint="send" disabled={!!files.length} aria-describedby="chat-input-hint" onChange={e => { if (!pending) setText(limitText(e.target.value, 2000)) }} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send() } }} className="col-start-2 row-start-1 min-h-12 min-w-0 w-full resize-none rounded-md border border-line bg-surface px-4 py-3 text-sm shadow-sm disabled:cursor-not-allowed disabled:bg-soft disabled:text-ink-secondary text-ink placeholder:text-ink-secondary [overflow-wrap:anywhere] focus-visible:!outline-brand-green" />
      <Button type="submit" variant="accent" className="col-start-3 row-start-1 size-12 min-h-12 rounded-full !border-brand-green !bg-brand-green p-0 text-white hover:!bg-brand-green/85 disabled:!border-line disabled:!bg-line disabled:!text-ink-secondary disabled:opacity-100" aria-label={pending ? '전송 중' : '전송'} onMouseDown={e => e.preventDefault()} disabled={!!pending || (!files.length && !text.trim())} busy={!!pending}>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" /></svg>
      </Button>
      <FileAttachment compact label="채팅 사진" value={files} onChange={next => { setFiles(next); setImageError(null) }} rules={attachmentPolicies.chat} busy={pending === 'image'} disabled={!!pending} hint="JPEG·PNG" />
      <p id="chat-input-hint" className="col-span-3 sr-only text-xs text-ink-secondary md:not-sr-only md:block">{files.length ? '사진을 전송합니다. 작성한 글은 보관되며 사진을 빼거나 전송한 뒤 이어 쓸 수 있습니다.' : 'Enter 전송 · Shift+Enter 줄바꿈 · 최대 2,000자'}</p>
    </form>
    {!!textError && <><ChatError error={textError} /><p className="text-sm">입력은 보존됩니다. 전송 결과가 불명확하면 대화를 확인한 뒤 다시 전송해주세요.</p></>}
    {!!imageError && <><ChatError error={imageError} /><p className="text-sm">{imageError instanceof ApiError && ['IMAGE_TOO_LARGE', 'IMAGE_TYPE_NOT_ALLOWED', 'IMAGE_COUNT_EXCEEDED', 'PAYLOAD_TOO_LARGE'].includes(imageError.code) ? '사진 업로드가 거부되었습니다. 선택한 파일을 확인해주세요.' : '사진 전송 완료를 확인하지 못했습니다. 선택은 보존되며 대화를 확인한 뒤 다시 시도해주세요.'}</p></>}
  </section>
}
