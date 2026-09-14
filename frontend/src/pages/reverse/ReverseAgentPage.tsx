import { Link, useParams } from 'react-router'
import { CheckCircleIcon } from '../../AppShell/icons'
import { won } from '../../data/mockData'
import { useStore } from '../../data/store'
import SummaryLine from '../../features/reverse/SummaryLine'
import { cardClass } from '../../features/my/ui'

/** 예약 상태별 표시. 어휘는 `TargetReservation['status']` 그대로이며 확장하지 않는다. */
const statusLabel = {
  ACTIVE: '목표가 매칭 대기 중',
  PAYMENT_PENDING: '결제 진행 중',
  DONE: '구매 완료 · 예약 종료',
  CANCELLED: '예약구매 해제됨',
  EXPIRED: '공연 시작 · 예약 만료',
} as const

/**
 * 원본 `reverse-agent` (5025). 걸어둔 목표가 예약 1건을 보여주고 해제한다.
 * 가격은 감시 중인 역경매의 fixture 값이며 시간이 지나도 움직이지 않는다.
 */
export default function ReverseAgentPage() {
  const { id } = useParams()
  const { targetReservations, reverseListings, getTicket, cancelTargetReservation } = useStore()
  const reservation = targetReservations.find((t) => t.id === id)
  const listing = reverseListings.find((l) => l.id === reservation?.reverseListingId)
  const ticket = listing && getTicket(listing.ticketId)

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-4">
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">역경매 목표가 예약</h1>

      {!reservation || !listing || !ticket ? (
        <p className="rounded-md bg-surface p-4 text-sm text-ink-secondary">
          목표가 예약을 찾을 수 없어요.{' '}
          <Link to="/agents" className="font-bold text-green-deep underline">
            예약구매 목록으로 가기
          </Link>
        </p>
      ) : (
        <>
          {/* 원본 `.watch-hero`. */}
          <section className="rounded-md bg-ink p-5 text-surface">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-pill bg-green-deep px-2 py-1 text-xs font-bold">
                {statusLabel[reservation.status]}
              </span>
              <span className="text-xs">{ticket.title}</span>
            </div>
            <h2 className="mt-3 text-base font-bold">
              {reservation.status === 'ACTIVE'
                ? '목표 가격을 기다리고 있어요'
                : '이 예약은 더 이상 감시하지 않아요'}
            </h2>
            <p className="mt-1 text-3xl font-extrabold">{won(listing.currentPrice)}</p>
            <p className="mt-1 text-xs">
              다음 가격 {won(listing.nextPrice)} · {listing.nextDropLabel}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-sm bg-surface/10 p-3">
                <dt className="text-xs">목표 구매가</dt>
                <dd className="text-sm font-bold">{won(reservation.targetPrice)} 이하</dd>
              </div>
              <div className="rounded-sm bg-surface/10 p-3">
                <dt className="text-xs">최대 총 결제</dt>
                <dd className="text-sm font-bold">{won(reservation.maxTotal)}</dd>
              </div>
            </dl>
          </section>

          {/* 원본 `.status-checks`. 마지막 항목만 아직 일어나지 않은 대기 조건이다 —
              일어나지 않은 일을 완료로 표시하지 않는다. */}
          <ul className={`${cardClass} flex flex-col gap-2`}>
            {reservation.checklist.map((item, i) => {
              const waiting = i === reservation.checklist.length - 1
              return (
                <li key={item} className="flex items-start gap-2 text-xs text-ink">
                  {waiting ? (
                    <span
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 rounded-full border-2 border-orange"
                    />
                  ) : (
                    <CheckCircleIcon className="mt-0.5 size-4 shrink-0 text-green-deep" />
                  )}
                  {item}
                </li>
              )
            })}
          </ul>

          <div className={cardClass}>
            <SummaryLine label="구매 매수" value={reservation.quantityLabel} />
            <SummaryLine label="현재가" value={won(listing.currentPrice)} />
            <SummaryLine
              label="목표 구매가"
              value={`${won(reservation.targetPrice)} 이하`}
            />
            <SummaryLine label="결제수단" value={reservation.methodLabel} />
            <SummaryLine label="구매 후" value="예약구매 자동 종료" />
          </div>

          <p className="rounded-md bg-soft p-3 text-xs text-ink">
            <b className="font-bold">여러 구매자가 같은 목표가를 기다릴 수 있어요.</b> 목표가에
            도달하면 안전결제가 먼저 완료된 구매자에게 선착순 거래가 확정됩니다. 다른 구매자가
            먼저 결제한 경우 <b className="font-bold">결제 승인이 발생하지 않습니다.</b>
          </p>
          <p className="rounded-md bg-soft p-3 text-xs text-ink">
            <b className="font-bold">선점에 실패해도 안심하세요.</b> 결제가 승인되지 않은 경우
            카드 청구는 발생하지 않으며, 이 예약구매는 공연 시작 시 자동 종료됩니다.
          </p>

          {reservation.status === 'ACTIVE' ? (
            <button
              type="button"
              onClick={() => cancelTargetReservation(reservation.id)}
              className="min-h-[52px] rounded-md border border-orange bg-orange-soft text-base font-bold text-ink"
            >
              목표가 예약구매 해제
            </button>
          ) : (
            <Link
              to={`/reverse/listings/${listing.id}`}
              className="grid min-h-[52px] place-items-center rounded-md border border-line bg-surface text-base font-bold text-ink"
            >
              역경매 티켓 다시 보기
            </Link>
          )}
        </>
      )}
    </div>
  )
}
