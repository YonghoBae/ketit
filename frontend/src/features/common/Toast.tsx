import { useEffect, useState } from 'react'

/**
 * 동작을 마쳤다고 알리는 짧은 알림.
 *
 * <p>**본문 흐름에 끼워 넣지 않는다.** 예전에는 판매 관리 맨 위에 문단으로 들어가서, 매물을
 * 숨기거나 삭제할 때마다 탭·목록이 통째로 아래로 밀렸다 — 방금 누른 버튼이 손가락 아래에서
 * 움직이고, 알림이 사라지면 또 한 번 튄다. 떠 있는 층에 두면 아래가 그대로 있는다.
 *
 * <p>하단 탭 위에 띄우고 잠시 뒤 스스로 사라진다. 실패는 이걸로 알리지 않는다 — 오류는
 * 사라지면 안 되므로 `ErrorState`가 본문에 남긴다.
 *
 * <p>**`role="status"` 상자는 메시지가 없어도 비워 둔 채 그려 둔다.** 라이브 영역을 메시지와
 * 함께 새로 마운트하면 스크린리더가 영역을 등록하기 전에 내용이 들어와 첫 알림을 읽지 않는
 * 경우가 있다(특히 iOS VoiceOver). 영역은 그대로 두고 안의 글자만 바꾼다.
 */
export default function Toast({ message, onDone, duration = 4000 }: { message: string; onDone: () => void; duration?: number }) {
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4
        bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-8"
    >
      {/* 메시지가 바뀌면 새 컴포넌트를 마운트해 퇴장 상태를 자연스럽게 초기화한다. */}
      {message && <ToastMessage key={message} message={message} onDone={onDone} duration={duration} />}
    </div>
  )
}

function ToastMessage({ message, onDone, duration }: { message: string; onDone: () => void; duration: number }) {
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    const fade = window.setTimeout(() => setLeaving(true), duration)
    const done = window.setTimeout(onDone, duration + 200)
    return () => { window.clearTimeout(fade); window.clearTimeout(done) }
  }, [message, duration, onDone])

  return (
    <p className={`max-w-sm rounded-pill bg-ink px-4 py-3 text-center text-sm font-semibold text-white shadow-lg transition-opacity duration-200 motion-reduce:transition-none ${leaving ? 'opacity-0' : 'opacity-100'}`}>{message}</p>
  )
}
