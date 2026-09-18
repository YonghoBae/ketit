import { Link, useParams } from 'react-router'
import { HeartIcon } from '../../AppShell/icons'
import { won } from '../../data/mockData'

type Props = {
  /** CTA 문구에 들어갈 결제 총액 */
  amount: number
  onPurchase: () => void
}

/**
 * 원본 detail `.deal-actions`. 모바일 전용 고정 액션바 — 데스크톱(≥768px)은
 * 종전대로 본문 안의 인라인 CTA를 쓴다. 관심/채팅은 이번 이관에서 제외된
 * 화면이라 스텁 라우트로 연결한다.
 */
export default function DetailActionBar({ amount, onPurchase }: Props) {
  const { ticketId } = useParams()
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-line bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
      <Link
        to="/my"
        aria-label="관심 티켓에 담기"
        className="grid size-12 shrink-0 place-items-center rounded-md border border-line text-ink"
      >
        <HeartIcon />
      </Link>
      <Link
        to={`/tickets/${ticketId}/offers`}
        className="grid h-12 flex-1 place-items-center rounded-md border border-line px-2 text-center text-xs font-bold text-ink"
      >
        가격제안
      </Link>
      <button
        type="button"
        onClick={onPurchase}
        className="grid h-12 flex-[1.3] place-items-center rounded-md bg-ink px-2 text-sm font-bold text-surface"
      >
        {won(amount)} 안전결제
      </button>
    </div>
  )
}
