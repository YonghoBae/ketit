import { useEffect, useState } from 'react'
import type { ChatImage, ChatMessage } from '../../api/chat'
import { chatWorkspace } from './workspace'
import Button from '../common/Button'
import { EmptyNote } from '../my/ui'
function ProtectedImage({ image, token }: { image: ChatImage; token: string }) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState(false)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    let objectUrl = ''
    chatWorkspace.image(token, image.imageId).then(blob => {
      if (active) { objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); setError(false) }
    }).catch(() => { if (active) setError(true) })
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [token, image.imageId, revision])
  return <figure className="min-w-0"><figcaption className="break-all text-xs">{image.originalName}</figcaption>{url ? <img src={url} alt={image.originalName} onError={() => { setUrl(''); setError(true) }} className="mt-2 max-h-80 max-w-full rounded-md object-contain" /> : error ? <Button variant="secondary" onClick={() => setRevision(v => v + 1)}>사진 다시 불러오기</Button> : <p role="status">사진을 불러오는 중이에요.</p>}</figure>
}
export default function MessageList({ messages, myId, token }: { messages: ChatMessage[]; myId: number; token: string }) {
  return <>{!messages.length && <EmptyNote>아직 메시지가 없습니다. 티켓 전달에 필요한 대화를 시작해보세요.</EmptyNote>}<ol aria-label="주문 메시지" className="grid min-w-0 gap-3">{messages.map(message => <li key={message.messageId} className={`min-w-0 max-w-[90%] rounded-lg p-3 ${message.senderId === myId ? 'justify-self-end bg-green-soft' : 'justify-self-start bg-surface border border-line'}`}>
    <p className="mb-1 text-xs font-bold">{message.senderId === myId ? '나' : '상대방'}</p>
    {message.type === 'TEXT' ? <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.text}</p> : <div className="grid min-w-0 gap-3">{message.images.map(image => <ProtectedImage key={image.imageId} image={image} token={token} />)}</div>}
    <time dateTime={message.createdAt} className="mt-2 block text-xs text-ink-secondary">{new Date(message.createdAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</time>
  </li>)}</ol></>
}
