import { Fragment, useEffect, useState } from 'react'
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
  return <>{!messages.length && <EmptyNote>아직 메시지가 없습니다. 티켓 전달에 필요한 대화를 시작해보세요.</EmptyNote>}<ol aria-label="주문 메시지" className="grid min-w-0 gap-2 px-1 py-3">{messages.map((message, index) => {
    const mine = message.senderId === myId
    const day = new Date(message.createdAt).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' })
    const previousDay = index ? new Date(messages[index - 1].createdAt).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' }) : ''
    const time = new Date(message.createdAt).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit' })
    return <Fragment key={message.messageId}>{day !== previousDay && <li className="my-3 flex items-center gap-3 text-[11px] text-ink-secondary before:h-px before:flex-1 before:bg-green-line after:h-px after:flex-1 after:bg-green-line"><time dateTime={message.createdAt}>{day}</time></li>}<li className={`flex min-w-0 items-end gap-1.5 ${mine ? 'justify-end' : 'justify-start'}`}>
      {mine && <time dateTime={message.createdAt} className="mb-0.5 shrink-0 text-[10px] text-ink-secondary">{time}</time>}
      <div className={`min-w-0 max-w-[78%] px-3.5 py-2.5 shadow-sm ${mine ? 'rounded-[18px_18px_4px_18px] bg-[#343936] text-white' : 'rounded-[18px_18px_18px_4px] bg-white text-ink'}`}>
        {message.type === 'TEXT' ? <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.text}</p> : <div className="grid min-w-0 gap-3">{message.images.map(image => <ProtectedImage key={image.imageId} image={image} token={token} />)}</div>}
      </div>
      {!mine && <time dateTime={message.createdAt} className="mb-0.5 shrink-0 text-[10px] text-ink-secondary">{time}</time>}
    </li></Fragment>
  })}</ol></>
}
