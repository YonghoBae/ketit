import type { AutomaticPurchase } from '../../api/commerce'
import Modal from '../common/Modal'
import { conditionRows } from './agentConditions'

/**
 * 자동구매 조건 전체. 카드는 칩 몇 개만 보여주고 나머지는 여기서 편다(설계 §3.2).
 *
 * 인라인으로 펼치지 않는 이유는 카드 높이가 변하면 아래 카드가 밀리고, 목록 가운데서
 * 누르면 보던 카드가 화면 밖으로 튀기 때문이다. `Modal`은 Radix라 포커스 가둠·Escape·
 * 배경 스크롤 잠금이 이미 들어 있고 데스크톱에서는 가운데 모달이 된다.
 */
export default function AgentConditionSheet({
  open, agent, title, eventInfo, sessionStartsAt, expiresLabel, onClose,
}: {
  open: boolean
  agent: AutomaticPurchase
  title: string
  /** 만료 **시각**(절대값). 카드는 남은 시간만 보여주므로 확실히 알고 싶은 사람을 위해 여기 둔다. */
  expiresLabel: string
  eventInfo?: string
  /** 조건에 건 회차의 시작 시각. 모르면 `지정 회차`로 적는다. */
  sessionStartsAt?: string | null
  onClose: () => void
}) {
  return (
    <Modal open={open} onClose={onClose} title="자동구매 조건" placement="bottom">
      <p className="mb-1 text-sm font-bold text-ink">{title}</p>
      {eventInfo && <p className="mb-4 text-xs text-ink-secondary">{eventInfo}</p>}
      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2.5 text-sm">
        <dt className="whitespace-nowrap text-ink-secondary">만료 시각</dt>
        <dd className="font-bold tabular-nums">{expiresLabel}</dd>
        {conditionRows(agent, sessionStartsAt).map((row) => (
          <div key={row.label} className="contents">
            <dt className="whitespace-nowrap text-ink-secondary">{row.label}</dt>
            <dd className="font-bold tabular-nums">{row.value}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  )
}
