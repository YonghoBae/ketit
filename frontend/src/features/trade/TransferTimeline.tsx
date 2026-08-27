import { transferEvents } from '../../data/mockData'
import type { Order } from '../../data/mockData'

/** 원본 `trade` 화면의 양도 진행 단계. 주문 상태 4단계(`EscrowTimeline`)와 별개다. */
export default function TransferTimeline({ order }: { order: Order }) {
  return (
    <ol className="flex flex-col gap-3 rounded-md bg-surface p-4">
      {transferEvents(order).map((event) => (
        <li key={event.id} className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-pill ${
              event.done ? 'bg-green' : 'bg-line'
            }`}
          />
          <div className="flex-1">
            <p className="text-sm font-semibold text-ink">{event.title}</p>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {event.description} · {event.timeLabel}
            </p>
          </div>
        </li>
      ))}
    </ol>
  )
}
