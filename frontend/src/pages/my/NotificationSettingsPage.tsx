import { useState } from "react";
import { BellIcon, MessageIcon } from "../../AppShell/icons";
import { ClockIcon } from "../../features/my/ui";
import { IconCircle, Toggle } from "../../ui";
import { notificationSettings } from "../../data/mockData";

/** 원본 `notification-settings`의 줄별 `m-ico` 심볼 (bell · clock · message). */
const rowIcon: Record<string, React.ReactNode> = {
  "noti-match": <BellIcon />,
  "noti-drop": <ClockIcon />,
  "noti-chat": <MessageIcon />,
};

/** 원본 `notification-settings` 5614. 토글은 로컬 상태다 — 서버도 store도 없다. */
export default function NotificationSettingsPage() {
  const [on, setOn] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(notificationSettings.map((s) => [s.id, s.defaultOn])),
  );

  return (
    <div>
      <h1 className="sr-only">알림 설정</h1>
      <section className="overflow-hidden rounded-md bg-surface pt-3 pb-1 shadow-sm">
        <h2 className="px-4 text-xs font-semibold text-ink-secondary">
          실시간 푸시 알림
        </h2>
        <ul>
          {notificationSettings.map((setting) => (
            <li key={setting.id}>
              <label className="flex min-h-[56px] cursor-pointer items-center gap-3 px-4 py-3">
                <IconCircle>{rowIcon[setting.id]}</IconCircle>
                <span className="min-w-0 flex-1">
                  <strong className="block text-sm font-bold text-ink">
                    {setting.title}
                  </strong>
                  <span className="text-xs text-ink-secondary">
                    {setting.description}
                  </span>
                </span>
                <Toggle
                  label={setting.title}
                  checked={on[setting.id]}
                  onChange={(next) =>
                    setOn((prev) => ({ ...prev, [setting.id]: next }))
                  }
                />
              </label>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
