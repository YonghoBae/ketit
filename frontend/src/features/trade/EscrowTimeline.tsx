import type { OrderStatus } from '../../data/mockData'

const steps = [
  {
    title: '1. 결제 완료 (PAID)',
    body: '등록된 카드로 안전결제가 승인되었어요.',
  },
  {
    title: '2. 티켓 전달 (TICKET_SENT)',
    body: '판매자가 모바일 티켓 링크를 구매자에게 전송해요.',
  },
  {
    title: '3. GETIT 대금 보관 (에스크로)',
    body: '현장 확인을 위해 공연 시점까지 대금을 보호해요.',
  },
  {
    title: '4. 구매확정 → 판매자 정산 (CONFIRMED)',
    body: '구매확정 시 판매자 정산계좌로 대금이 100% 입금돼요.',
  },
]

export default function EscrowTimeline({ status }: { status: OrderStatus }) {
  const done = status === 'CONFIRMED' ? 4 : 1

  return (
    <ol className="flex flex-col gap-3 rounded-md bg-surface p-4">
      {steps.map((step, i) => {
        const complete = i < done
        return (
          <li key={step.title} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-pill ${
                complete ? 'bg-green' : 'bg-line'
              }`}
            />
            <div className="flex-1">
              <p className="text-sm font-semibold text-ink">{step.title}</p>
              <p className="mt-0.5 text-xs text-ink-secondary">{step.body}</p>
            </div>
            <span
              className={`rounded-pill px-2 py-0.5 text-xs font-semibold ${
                complete ? 'bg-green-soft text-green-deep' : 'bg-soft text-ink-secondary'
              }`}
            >
              {complete ? '완료' : '대기'}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
