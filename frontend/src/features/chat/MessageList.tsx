import { Fragment, useEffect, useState } from 'react'
import type { ChatImage, ChatMessage } from '../../api/chat'
import Bubble from './Bubble'
import { chatWorkspace } from './workspace'
import Button from '../common/Button'
import Modal from '../common/Modal'
import { formatSeoul } from '../common/datetime'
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
  const [viewing, setViewing] = useState(false)
  const fail = () => { setUrl(''); setError(true) }
  // 파일명(`IMG_0412.jpg`)은 화면에 적지 않는다 — 사진마다 붙으면 티켓 QR 캡처 위에 읽을
  // 필요 없는 글자만 늘어난다. 뜻은 `alt`와 버튼 이름이 진다.
  // 뷰어는 같은 object URL을 쓴다. 다시 받지 않으므로 권한 URL을 재발급할 일도 없고, 사진이
  // 깨지면(`fail`) URL이 비면서 뷰어도 닫히고 아래 `다시 불러오기`로 돌아간다.
  return <div className="min-w-0">{url ? <>
    <button type="button" aria-label={`사진 크게 보기: ${image.originalName}`} onClick={() => setViewing(true)} className="block max-w-full cursor-zoom-in rounded-md">
      <img src={url} alt={image.originalName} onError={fail} className="max-h-80 max-w-full rounded-md object-contain" />
    </button>
    <Modal viewer open={viewing} onClose={() => setViewing(false)} title={`사진 보기: ${image.originalName}`}>
      <img src={url} alt={image.originalName} onError={fail} className="max-h-dvh max-w-full object-contain" />
    </Modal>
  </> : error ? <Button variant="secondary" onClick={() => setRevision(v => v + 1)}>사진 다시 불러오기</Button> : <p role="status">사진을 불러오는 중이에요.</p>}</div>
}
export default function MessageList({ messages, myId, token }: { messages: ChatMessage[]; myId: number; token: string }) {
  if (!messages.length) return <div className="grid min-h-[calc(100dvh-19rem)] place-items-center px-6 text-center md:min-h-[45dvh]">
    <p className="inline-flex items-center gap-1.5 text-sm font-normal text-ink-secondary">첫 메시지를 보내 티켓 전달 방법을 확인해보세요.<svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0 text-brand-green" fill="currentColor"><path d="M12 1.5c.9 6.1 4.4 9.6 10.5 10.5-6.1.9-9.6 4.4-10.5 10.5C11.1 16.4 7.6 12.9 1.5 12 7.6 11.1 11.1 7.6 12 1.5Z" /></svg></p>
  </div>
  return <ol aria-label="주문 메시지" className="grid min-w-0 gap-2 px-1 py-3">{messages.map((message, index) => {
    const mine = message.senderId === myId
    const day = new Date(message.createdAt).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' })
    const previousDay = index ? new Date(messages[index - 1].createdAt).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' }) : ''
    const time = formatSeoul(message.createdAt, { hour: '2-digit', minute: '2-digit' })
    return <Fragment key={message.messageId}>{day !== previousDay && <li className="my-3 flex items-center gap-3 text-[11px] text-ink-secondary before:h-px before:flex-1 before:bg-green-line after:h-px after:flex-1 after:bg-green-line"><time dateTime={message.createdAt}>{day}</time></li>}<li className={`flex min-w-0 items-end gap-1.5 ${mine ? 'justify-end' : 'justify-start'}`}>
      {mine && <time dateTime={message.createdAt} className="mb-0.5 shrink-0 text-[10px] text-ink-secondary">{time}</time>}
      <Bubble from={mine ? 'me' : 'peer'} className="ml-0! min-w-0 max-w-[78%]">
        {message.type === 'TEXT' ? <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.text}</p> : <div className="grid min-w-0 gap-3">{message.images.map(image => <ProtectedImage key={image.imageId} image={image} token={token} />)}</div>}
      </Bubble>
      {!mine && <time dateTime={message.createdAt} className="mb-0.5 shrink-0 text-[10px] text-ink-secondary">{time}</time>}
    </li></Fragment>
  })}</ol>
}
