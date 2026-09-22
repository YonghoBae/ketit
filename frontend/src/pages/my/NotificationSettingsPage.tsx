import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import PushToggle from '../../features/notifications/PushToggle'
import { notificationSettingsWorkspace } from '../../features/notifications/workspace'

/**
 * 두 절은 서로 독립이다. SMS 조회가 실패해도 푸시 절은 그대로 동작한다 — 한쪽은
 * 서버 설정이고 다른 한쪽은 이 기기의 브라우저 구독이라 실패 원인이 겹치지 않는다.
 */
export default function NotificationSettingsPage() {
  const { token, user } = useAuth()
  // 이 화면이 프로필을 따로 조회하지 않는다. AuthProvider가 이미 들고 있는 값이다.
  const verified = user?.phoneVerified ?? false
  const [sms, setSms] = useState(false)
  const [loading, setLoading] = useState(token !== null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!token) return
    let live = true
    notificationSettingsWorkspace.notificationSettings(token).then(
      (settings) => { if (live) { setSms(settings.sms); setError('') } },
      () => { if (live) setError('문자 알림 설정을 불러오지 못했습니다.') },
    ).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [token])

  async function changeSms(next: boolean) {
    if (!token || saving) return
    setSaving(true)
    setError('')
    try {
      const settings = await notificationSettingsWorkspace.updateNotificationSettings(token, { sms: next })
      setSms(settings.sms)
    } catch {
      setError('문자 알림 설정을 저장하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-5">
      <h1 className="sr-only">알림 설정</h1>
      <PushToggle token={token} />
      <section className="grid gap-2" aria-labelledby="sms-title">
        <h2 id="sms-title" className="px-1 text-xs font-bold text-ink-secondary">SMS 알림</h2>
        <div className="overflow-hidden rounded-md bg-surface shadow-sm">
          {/* 인증된 번호가 없으면 켜도 문자가 가지 않는다. 그 사실을 문장으로 알리고 토글을
              그대로 두는 대신, 이 자리를 인증하러 가는 줄로 바꾼다 — 켤 수는 있는데 아무 일도
              일어나지 않는 컨트롤이 결함이지 설명이 부족한 게 아니다(frontend/CLAUDE.md). */}
          {verified ? (
            <label className="flex min-h-[56px] cursor-pointer items-center gap-3 px-4 py-3">
              <strong className="min-w-0 flex-1 text-sm font-bold text-ink">문자 메시지로 받기</strong>
              <input
                type="checkbox"
                className="toggle toggle-primary shrink-0"
                checked={sms}
                disabled={loading || saving || !token}
                onChange={(event) => void changeSms(event.target.checked)}
              />
            </label>
          ) : (
            <Link to="/my/profile" className="flex min-h-[56px] items-center gap-3 px-4 py-3 transition-colors hover:bg-soft">
              <strong className="min-w-0 flex-1 text-sm font-bold text-ink">문자로 받으려면 번호 인증</strong>
              <span aria-hidden="true" className="shrink-0 text-sm text-ink-secondary">›</span>
            </Link>
          )}
        </div>
        {error && <p role="alert" className="rounded-md bg-orange-soft p-3 text-sm font-semibold text-ink">{error}</p>}
      </section>
    </div>
  )
}
