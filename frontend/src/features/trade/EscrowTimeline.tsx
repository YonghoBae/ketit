import { escrowSteps, type Order } from '../../data/mockData'

/** 원본 `escrow` 화면의 주문 상태 흐름. 단계 판정은 `escrowSteps`가 한다. */
export default function EscrowTimeline({ order }: { order: Order }) {
  return (
    <ol className="flex flex-col gap-3 rounded-md bg-surface p-4">
      {escrowSteps(order).map((step) => (
        <li key={step.title} className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-pill ${
              step.done ? 'bg-green' : 'bg-line'
            }`}
          />
          <div className="flex-1">
            <p className="text-sm font-semibold text-ink">{step.title}</p>
            <p className="mt-0.5 text-xs text-ink-secondary">{step.body}</p>
          </div>
          <span
            className={`shrink-0 rounded-pill px-2 py-0.5 text-xs font-semibold ${
              step.done ? 'bg-green-soft text-green-deep' : 'bg-soft text-ink-secondary'
            }`}
          >
            {step.state}
          </span>
        </li>
      ))}
    </ol>
  )
}
