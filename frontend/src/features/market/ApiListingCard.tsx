import { Link } from 'react-router'
import type { ListingSearchItem } from '../../api/useListingSearch'
import { won } from '../../data/mockData'
import TicketTear from './TicketTear'

const deliveryLabel: Record<string, string> = {
  PIN: '모바일 PIN',
  ONSITE: '현장 전달',
  SHIPPING: '실물 배송',
  OTHER: '기타',
}

/**
 * `compact`는 데스크톱에서도 가로 배치를 유지한다. 기본값(그리드)은 md 이상에서 세로로
 * 뒤집혀 포스터가 `aspect-[2/3] w-full`이 되는데, 챗봇 답의 가로 캐러셀에서는 그 규칙이
 * 카드를 360×685px로 키운다 — 대화 한 턴이 화면을 다 먹는다.
 */
export default function ApiListingCard({ item, compact }: { item: ListingSearchItem; compact?: boolean }) {
  const date = new Intl.DateTimeFormat('ko-KR', {
    month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit',
  }).format(new Date(item.sessionStartsAt))
  const seat = item.seatType === 'STANDING'
    ? `${item.seatGrade} ${item.zone ?? ''}`.trim()
    : [item.seatGrade, item.floor ? `${item.floor}층` : '', item.zone, item.rowNo ? `${item.rowNo}열` : ''].filter(Boolean).join(' ')

  return (
    <Link
      to={`/tickets/${item.listingId}`}
      className={`flex gap-3 rounded-md bg-surface p-3 transition-transform hover:-translate-y-0.5 ${compact ? '' : 'md:flex-col md:p-4'}`}
    >
      {item.performance.posterUrl ? (
        <img src={item.performance.posterUrl} alt="" width={320} height={440} className={`-my-3 -ml-3 w-24 shrink-0 self-stretch rounded-l-md object-cover ${compact ? '' : 'md:m-0 md:aspect-[2/3] md:w-full md:self-auto md:rounded-sm'}`} />
      ) : (
        <div aria-hidden="true" className={`-my-3 -ml-3 w-24 shrink-0 rounded-l-md bg-soft ${compact ? '' : 'md:m-0 md:aspect-[2/3] md:w-full md:rounded-sm'}`} />
      )}
      <TicketTear className={compact ? '' : 'md:-mx-4 md:my-0 md:h-px md:w-auto md:self-auto'} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap gap-1">
          {item.type === 'DUTCH' && <span className="rounded-pill bg-orange-soft px-2 py-0.5 text-xs font-semibold">실시간 인하</span>}
          {item.sellerAttestedAdjacent && <span className="rounded-pill bg-green-soft px-2 py-0.5 text-xs font-semibold text-green-deep">연석 보증</span>}
        </div>
        <h3 className="text-base font-bold text-ink">{item.performanceTitle}</h3>
        <p className="truncate text-xs text-ink-secondary">{date} · {item.venueName}</p>
        <p className="text-xs text-ink-secondary">{seat} · {item.quantity}매</p>
        <div className="mt-auto">
          <p className="text-lg font-bold text-ink">{won(item.unitPrice)}</p>
          <p className="truncate text-xs text-ink-secondary">정가 {won(item.faceValue)} · {item.delivery.map((value) => deliveryLabel[value] ?? value).join(', ')}</p>
        </div>
      </div>
    </Link>
  )
}
