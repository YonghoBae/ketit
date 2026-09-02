import { transferEvents } from '../../data/mockData'
import type { Order } from '../../data/mockData'
import { stepDot } from './stepDot'

/** 원본 `trade` 화면의 양도 진행 단계. 주문 상태 4단계(`EscrowTimeline`)와 별개다. */
export default function TransferTimeline({ order }: { order: Order }) {
  return (
    <ol className="divide-y divide-line rounded-md bg-surface px-3.5">
      {transferEvents(order).map((event) => (
        <li key={event.id} className="flex items-start gap-3 py-3.5">
          <span aria-hidden="true" className={stepDot(event)} />
          <div className="flex-1">
            <p className="text-sm font-semibold text-ink">{event.title}</p>
            <p className="mt-0.5 text-xs text-ink-secondary">{event.description}</p>
          </div>
          {/* 원본 `.timeline-row time` — 배경 없는 우측 정렬 보조 텍스트. */}
          <span className="shrink-0 text-xs font-medium text-ink-secondary">
            {event.timeLabel}
          </span>
        </li>
      ))}
    </ol>
  )
}
