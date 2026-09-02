import { useState } from 'react'
import { notificationSettings } from '../../data/mockData'

/** 원본 `notification-settings` 5614. 토글은 로컬 상태다 — 서버도 store도 없다. */
export default function NotificationSettingsPage() {
  const [on, setOn] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(notificationSettings.map((s) => [s.id, s.defaultOn])),
  )

  return (
    <div>
      <h1 className="sr-only">알림 설정</h1>
      <h2 className="mb-2 px-1 text-xs font-bold text-ink-secondary">실시간 푸시 알림</h2>
      <ul className="divide-y divide-line-subtle overflow-hidden rounded-md bg-surface shadow-sm">
        {notificationSettings.map((setting) => (
          <li key={setting.id}>
            <label className="flex min-h-[56px] cursor-pointer items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <strong className="block text-sm font-bold text-ink">{setting.title}</strong>
                <span className="text-xs text-ink-secondary">{setting.description}</span>
              </span>
              <input
                type="checkbox"
                className="h-6 w-6 shrink-0 accent-green-deep"
                checked={on[setting.id]}
                onChange={(e) => setOn((prev) => ({ ...prev, [setting.id]: e.target.checked }))}
              />
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}
