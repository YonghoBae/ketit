import { useEffect, useRef, useState } from 'react'
import Button from '../common/Button'
import { pushNotes } from './pushNotes'
import { pushWorkspace } from './workspace'

const dismissedKey = 'ketit.push-prompt-dismissed'

function wasDismissed(): boolean {
  try { return window.localStorage.getItem(dismissedKey) === '1' } catch { return false }
}

function rememberDismissed() {
  // 저장소가 막힌 브라우저(사생활 모드 등)에서는 기억하지 못해도 이번 화면에서는 닫힌다.
  try { window.localStorage.setItem(dismissedKey, '1') } catch { /* 기억하지 못할 뿐이다 */ }
}

/**
 * 이 기기에 알림을 켜라고 한 번 권하는 카드. 판매자는 설정 화면까지 가서 푸시를 켜지 않아
 * 구매자의 채팅을 놓치기 쉽다 — 그래서 알림이 곧 필요해지는 순간(채팅방 진입·결제 완료)에 띄운다.
 *
 * 뜨는 조건은 넷이다. 이 브라우저가 푸시를 받을 수 있고(iOS 탭처럼 설치가 필요한 곳은 켜기를
 * 눌러도 소용이 없다), 권한을 아직 묻지 않았고(허용·거절한 사람에게 다시 권하면 누를 수 있는데
 * 아무 일도 일어나지 않는다), 이 기기에 구독이 없고, 이 카드를 닫은 적이 없을 때.
 *
 * 권한 요청은 반드시 `켜기` 탭 안에서 시작한다. 화면이 뜨자마자 권한 대화를 띄우면 브라우저가
 * 막거나, 사용자가 무엇을 허락하는지 모른 채 거절해 다시는 물을 수 없게 된다.
 */
export default function PushPrompt({ token }: { token: string | null }) {
  const [visible, setVisible] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  // disabled 속성은 다음 렌더에야 붙는다. 한 태스크에 몰린 두 번째 탭은 이 ref로만 막힌다.
  const busyRef = useRef(false)

  useEffect(() => {
    if (!token || wasDismissed()) return
    if (pushWorkspace.pushSupport() !== 'SUPPORTED' || pushWorkspace.pushPermission() !== 'default') return
    let live = true
    // 탭 뒤에 받으면 네트워크 왕복이 사용자 활성화보다 오래 걸려 권한 요청이 거절된다(PushToggle과 같다).
    pushWorkspace.warmPushKey()
    pushWorkspace.currentSubscription().then(
      (subscription) => { if (live) setVisible(subscription === null) },
      () => {},
    )
    return () => { live = false }
  }, [token])

  function later() {
    rememberDismissed()
    setVisible(false)
  }

  async function enable() {
    if (!token || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try {
      const result = await pushWorkspace.enablePush(token)
      setNote(pushNotes[result])
      // 켰든 거절했든 다시 권할 이유가 없다. 켠 뒤에는 권한이 default가 아니라 어차피 안 뜬다.
      rememberDismissed()
      setVisible(false)
    } catch {
      // 실패는 사용자의 선택이 아니다. 기억하지 않고 카드를 남겨 다시 누를 수 있게 한다.
      setNote(pushNotes.UNCONFIGURED)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  if (!visible && !note) return null
  return (
    <div className="grid gap-1">
      {visible && (
        <section aria-labelledby="push-prompt-title" className="grid gap-2.5 rounded-md bg-surface px-4 py-3 shadow-sm">
          <div className="min-w-0">
            <strong id="push-prompt-title" className="block text-sm font-bold text-ink">이 기기로 알림 받기</strong>
            <p className="text-xs text-ink-secondary">새 채팅과 거래 소식을 바로 알려드려요.</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button busy={busy} onClick={() => void enable()}>켜기</Button>
            <Button variant="secondary" disabled={busy} onClick={later}>나중에</Button>
          </div>
        </section>
      )}
      {/* 결과는 탭 한참 뒤에 나온다. 오류가 아니므로 role="alert"가 아니다(ACC-PUSH-004). */}
      <p aria-live="polite" className="px-1 text-xs leading-5 text-ink-secondary">{note}</p>
    </div>
  )
}
