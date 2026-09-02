import { Link } from 'react-router'
import { useStore } from '../data/store'

/** 원본 chat-list (4165). 1:1 거래 채팅 목록 — 상단 `채팅` 타이틀 바는 AppShell이 그린다. */
export default function ChatListPage() {
  const { chatThreads } = useStore()

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">채팅</h1>
      <ul className="divide-y divide-line-subtle overflow-hidden rounded-md bg-surface shadow-sm">
        {chatThreads.map((thread) => (
          <li key={thread.id}>
            <Link
              to={`/chat/${thread.id}`}
              className="grid min-h-[70px] grid-cols-[46px_1fr_auto] items-center gap-3 px-4 py-3.5 hover:bg-soft"
            >
              <span
                aria-hidden="true"
                className="grid size-[46px] place-items-center rounded-pill border border-line bg-soft text-sm font-extrabold text-ink"
              >
                {thread.peerInitials}
              </span>
              <span className="min-w-0">
                <strong className="block truncate text-sm font-extrabold text-ink">
                  {thread.listTitle}
                </strong>
                <span className="mt-0.5 block truncate text-xs text-ink-secondary">
                  {thread.preview}
                </span>
              </span>
              <span className="flex flex-col items-end gap-1 text-right">
                <span className="text-xs text-ink-secondary">{thread.timeLabel}</span>
                {thread.unread > 0 && (
                  // 원본 `.unread-badge`는 스타일 없는 맨 숫자다 — 채움 알약이 아니다.
                  <span className="text-xs font-extrabold tabular-nums text-green-deep">
                    {thread.unread}
                    <span className="sr-only">건 읽지 않음</span>
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
