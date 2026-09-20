import { escrowSteps, type Order } from '../../data/mockData'
import { stepDot } from './stepDot'
import { StatusPill } from '../my/ui'

/** 원본 `escrow` 화면의 주문 상태 흐름. 단계 판정은 `escrowSteps`가 한다. */
export default function EscrowTimeline({ order }: { order: Order }) {
  return (
    <ol className="flex flex-col gap-3 rounded-md bg-surface p-4">
      {escrowSteps(order).map((step) => (
        <li key={step.title} className="flex items-start gap-3">
          <span aria-hidden="true" className={stepDot(step)} />
          <div className="flex-1">
            <p className="text-sm font-semibold text-ink">{step.title}</p>
            <p className="mt-0.5 text-xs text-ink-secondary">{step.body}</p>
          </div>
          <StatusPill on={step.done}>{step.state}</StatusPill>
        </li>
      ))}
    </ol>
  )
}
