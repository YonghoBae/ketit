import { useEffect, useRef, useState } from 'react'
import { pushWorkspace } from './workspace'

/**
 * 푸시를 못 받는 것은 실패가 아니라 하나의 상태다(`ACC-PUSH-004`). 지원하지 않는 브라우저,
 * 홈 화면 설치가 필요한 iOS, 권한을 거절한 사용자, 키가 없는 서버 모두 웹 알림함으로
 * 알림을 확인한다 — 그래서 이 컴포넌트에는 붉은 오류도 `role="alert"`도 없다.
 */
const notes = {
  UNSUPPORTED: '이 브라우저는 푸시 알림을 지원하지 않습니다. 웹 알림함에서 확인해주세요.',
  NEEDS_INSTALL: '홈 화면에 추가한 뒤 그 아이콘으로 열면 푸시 알림을 받을 수 있습니다.',
  ENABLED: '이 기기로 알림을 받습니다',
  DENIED: '브라우저에서 알림을 차단했습니다. 브라우저 설정에서 허용해주세요.',
  UNCONFIGURED: '지금은 푸시 알림을 보낼 수 없습니다.',
}

export default function PushToggle({ token }: { token: string | null }) {
  // 지원 여부가 먼저다. iOS 사파리 탭에서 enablePush()는 'DENIED'를 주는데, 그 어휘에
  // '미지원'이 없기 때문이다. 결과를 먼저 보면 탭 사용자에게 '차단됨'이라 말하게 된다.
  const [support] = useState(() => pushWorkspace.pushSupport())
  const [on, setOn] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  // disabled 속성은 다음 렌더에야 붙는다. 한 태스크에 몰린 두 번째 클릭은 이 ref로만 막힌다.
  const busyRef = useRef(false)
  // 마운트 조회는 느리다(getRegistration + getSubscription). 그 사이 사용자가 토글을 끝내면
  // 뒤늦게 도착한 결과가 방금 만든 상태를 덮어쓴다 — 그때는 결과를 버린다.
  const staleRef = useRef(false)

  // 서버는 이 기기가 구독 중인지 모른다. 구독은 기기마다 다르니 브라우저에게 묻는다.
  function readBrowser() {
    return pushWorkspace.currentSubscription().then((subscription) => setOn(subscription !== null), () => setOn(false))
  }

  useEffect(() => {
    staleRef.current = false
    if (support !== 'SUPPORTED') return
    // 공개키를 지금 받아 둔다. 클릭 뒤에 받으면 네트워크 왕복이 사용자 활성화보다
    // 오래 걸려 Notification.requestPermission()이 거절된다.
    pushWorkspace.warmPushKey()
    void pushWorkspace.currentSubscription().then(
      (subscription) => { if (!staleRef.current) setOn(subscription !== null) },
      () => {},
    )
    return () => { staleRef.current = true }
  }, [support])

  async function toggle(next: boolean) {
    if (!token || busyRef.current) return
    busyRef.current = true
    staleRef.current = true
    // 푸시는 서비스워커 준비·권한 확인·서버 등록까지 거쳐 SMS 설정보다 오래 걸린다.
    // 클릭 즉시 토글을 움직이고, 실패했을 때만 브라우저의 실제 구독 상태로 되돌린다.
    setOn(next)
    setBusy(true)
    setNote('')
    try {
      if (!next) {
        await pushWorkspace.disablePush(token)
        setOn(false)
        return
      }
      const result = await pushWorkspace.enablePush(token)
      setOn(result === 'ENABLED')
      setNote(notes[result])
    } catch {
      // 추측하지 않는다. disablePush는 unsubscribe를 먼저 하므로 실패 지점에 따라 구독이
      // 남아 있을 수도, 이미 해지됐을 수도 있다. 꺼짐으로 단정하면 실제로는 계속 푸시를
      // 받는 기기에 '꺼짐'이라고 쓰게 된다. 정본인 브라우저에서 다시 읽는다.
      if (next) setNote(notes.UNCONFIGURED)
      await readBrowser()
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <section className="grid gap-2" aria-labelledby="push-title">
      <h2 id="push-title" className="px-1 text-xs font-bold text-ink-secondary">푸시 알림</h2>
      <div className="overflow-hidden rounded-md bg-surface shadow-sm">
        {support === 'SUPPORTED' ? (
          <label className="flex min-h-[56px] cursor-pointer items-center gap-3 px-4 py-3">
            <span className="min-w-0 flex-1">
              <strong className="block text-sm font-bold text-ink">이 기기에서 푸시 알림 받기</strong>
              <span className="text-xs text-ink-secondary">거래·자동구매 소식을 기기 알림으로 받습니다.</span>
            </span>
            <input
              type="checkbox"
              className="toggle toggle-primary shrink-0"
              checked={on}
              disabled={busy || !token}
              onChange={(event) => void toggle(event.target.checked)}
            />
          </label>
        ) : (
          <p className="px-4 py-3 text-sm leading-6 text-ink-secondary">{notes[support]}</p>
        )}
      </div>
      {/* 토글 결과는 클릭 한참 뒤에 바뀐다. 오류가 아니므로 role="alert"는 아니지만,
          화면을 보지 않는 사용자에게도 결과가 전해져야 한다. */}
      <p aria-live="polite" className="px-1 text-xs leading-5 text-ink-secondary">{note}</p>
    </section>
  )
}
