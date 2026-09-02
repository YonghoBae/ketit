import { Link, useParams } from 'react-router'
import { CheckCircleIcon } from '../../AppShell/icons'
import { reservationStatusLabel, won } from '../../data/mockData'
import { useStore } from '../../data/store'
import { ClockIcon } from '../../AppShell/icons'
import SummaryLine from '../../features/reverse/SummaryLine'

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
              {/* 원본 `.pulse` — 초록 점 + 흰 글자. 초록 채움 알약이 아니다. */}
              <span className="flex items-center gap-1.5 text-xs font-bold">
                <span aria-hidden="true" className="size-2 rounded-pill bg-green" />
                {reservationStatusLabel[reservation.status]}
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
            {/* 원본 `.watch-target` — 구분선 하나 아래 민무늬 두 칸. 패널을 얹지 않는다. */}
            <dl className="mt-3.5 flex justify-between gap-3 border-t border-surface/20 pt-3.5">
              <div>
                <dt className="text-xs font-semibold">목표 구매가</dt>
                <dd className="mt-1 text-sm font-extrabold tabular-nums">
                  {won(reservation.targetPrice)} 이하
                </dd>
              </div>
              <div className="text-right">
                <dt className="text-xs font-semibold">최대 총 결제</dt>
                <dd className="mt-1 text-sm font-extrabold tabular-nums">
                  {won(reservation.maxTotal)}
                </dd>
              </div>
            </dl>
          </section>

          {/* 원본 `.status-checks`. 마지막 항목만 아직 일어나지 않은 대기 조건이다 —
              일어나지 않은 일을 완료로 표시하지 않는다. */}
          <ul className="flex flex-col gap-2 rounded-md bg-surface p-4 shadow-sm">
            {reservation.checklist.map((item, i) => {
              const waiting = i === reservation.checklist.length - 1
              return (
                <li key={item} className="flex items-start gap-2 text-xs text-ink">
                  {waiting ? (
                    // 원본은 회색 시계다 — 오렌지는 마감임박·인하 중 전용.
                    <ClockIcon className="mt-0.5 size-4 shrink-0 text-ink-secondary" />
                  ) : (
                    <CheckCircleIcon className="mt-0.5 size-4 shrink-0 text-green-deep" />
                  )}
                  {item}
                </li>
              )
            })}
          </ul>

          <div className="rounded-md bg-surface p-4 shadow-sm">
            <SummaryLine label="구매 매수" value={reservation.quantityLabel} />
            <SummaryLine label="현재가" value={won(listing.currentPrice)} />
            <SummaryLine
              label="목표 구매가"
              value={`${won(reservation.targetPrice)} 이하`}
            />
            <SummaryLine label="결제수단" value={reservation.methodLabel} />
            <SummaryLine label="구매 후" value="예약구매 자동 종료" />
          </div>

          {/* 원본 `.race-note` — 흰 카드에 굵은 제목 한 줄 + 보조 본문. 회색 채움이 아니다. */}
          <div className="rounded-md border border-line bg-surface p-3">
            <strong className="block text-xs font-extrabold text-ink">
              여러 구매자가 같은 목표가를 기다릴 수 있어요.
            </strong>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              목표가에 도달하면 안전결제가 먼저 완료된 구매자에게 선착순 거래가 확정됩니다. 다른
              구매자가 먼저 결제한 경우{' '}
              <b className="font-bold text-ink">결제 승인이 발생하지 않습니다.</b>
            </p>
          </div>
          <div className="rounded-md border border-line bg-surface p-3">
            <strong className="block text-xs font-extrabold text-ink">
              선점에 실패해도 안심하세요.
            </strong>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              결제가 승인되지 않은 경우 카드 청구는 발생하지 않으며, 이 예약구매는 공연 시작 시
              자동 종료됩니다.
            </p>
          </div>

          {reservation.status === 'ACTIVE' ? (
            <button
              type="button"
              onClick={() => cancelTargetReservation(reservation.id)}
              className="min-h-[52px] rounded-md border border-line bg-surface text-base font-bold text-ink"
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
