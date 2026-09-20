import { performanceTitle } from '../../features/market/performanceTitle'
import { Link, useParams } from 'react-router'
import { ShieldIcon } from '../../AppShell/icons'
import {
  sellersByTicket,
  sessionBoards,
  sessionShowtime,
  won,
  type ReverseListing,
  type Ticket,
} from '../../data/mockData'
import { useStore } from '../../data/store'
import SellerCard from '../../features/ticket/SellerCard'
import { cardClass } from '../../features/my/ui'

/**
 * 원본 `reverse-detail` (4864). 가격은 fixture 고정값이며 하락 틱을 시뮬레이션하지 않는다
 * — 타이머·`Date` 없음. `nextDropLabel`도 fixture 문자열이다.
 */
export default function ReverseDetailPage() {
  const { id } = useParams()
  const { reverseListings, getTicket } = useStore()
  const listing = reverseListings.find((l) => l.id === id)
  const ticket = listing && getTicket(listing.ticketId)

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only">자동인하 티켓</h1>

      {!listing || !ticket ? (
        <p className="rounded-md bg-surface p-4 text-sm text-ink-secondary">
          진행 중인 자동인하를 찾을 수 없어요.{' '}
          <Link to="/" className="font-bold text-brand-green underline">
            홈으로 돌아가기
          </Link>
        </p>
      ) : (
        <ReverseDetailBody listing={listing} ticket={ticket} />
      )}
    </div>
  )
}

function ReverseDetailBody({
  listing,
  ticket,
}: {
  listing: ReverseListing
  ticket: Ticket
}) {
  const session = sessionBoards[ticket.id]?.sessions.find((s) => s.id === listing.sessionId)
  const seller = sellersByTicket[ticket.id]
  const dropped = listing.startPrice - listing.currentPrice

  return (
    <>
      <div className="flex items-center justify-center rounded-md bg-ink p-4">
        <img
          src={ticket.poster}
          alt=""
          width={160}
          height={240}
          className="aspect-[2/3] w-[160px] rounded-md object-cover shadow-md"
        />
      </div>

      {/* 원본 `.reverse-panel` — 현재가 · 다음 가격 · 다음 인하까지. */}
      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-pill bg-orange-soft px-2 py-1 text-xs font-bold text-ink">
            자동인하 진행 중
          </span>
          <span className="text-xs text-ink-secondary">
            시작가 {won(listing.startPrice)} (정가)
          </span>
        </div>
        <p className="mt-3 text-xs text-ink-secondary">현재가</p>
        <p className="text-3xl font-extrabold text-ink">{won(listing.currentPrice)}</p>
        <p className="mt-2 text-xs text-ink-secondary">
          정가에서 {won(dropped)} 내려왔어요.{' '}
          <b className="font-bold text-ink">
            공연이 시작될 때까지 최저가격을 향해 자동으로 내려가요.
          </b>
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-sm bg-soft p-3">
            <dt className="text-xs text-ink-secondary">다음 가격</dt>
            <dd className="text-sm font-bold text-ink">{won(listing.nextPrice)}</dd>
          </div>
          <div className="rounded-sm bg-soft p-3">
            <dt className="text-xs text-ink-secondary">자동인하까지</dt>
            <dd className="text-sm font-bold text-brand-green">{listing.nextDropLabel}</dd>
          </div>
        </dl>
      </section>

      <dl className="grid grid-cols-3 gap-2">
        {[
          ['인하 금액', won(listing.stepAmount)],
          ['인하 주기', listing.stepIntervalLabel],
          ['인하 종료', listing.endLabel],
        ].map(([label, value]) => (
          <div key={label} className="rounded-md bg-soft p-3">
            <dt className="text-xs text-ink-secondary">{label}</dt>
            <dd className="mt-0.5 text-sm font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <div>
        <h2 className="text-xl font-bold text-ink">{performanceTitle(ticket.title, ticket.venue)}</h2>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-secondary">
          {session ? sessionShowtime(session) : ticket.dateLabel}
          <span className="rounded-pill bg-orange-soft px-2 py-0.5 text-xs font-bold text-ink">
            {session ? session.dday : ticket.dday}
          </span>
        </p>
      </div>

      <dl className="grid grid-cols-3 gap-3 rounded-md bg-surface p-4">
        {[
          ['좌석 등급', ticket.seatGrade],
          ['구역 · 열', ticket.seatDetail],
          ['매수', ticket.quantityLabel],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-ink-secondary">{label}</dt>
            <dd className="text-sm font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <dl className="rounded-md bg-surface p-4">
        <dt className="text-xs text-ink-secondary">캐스팅</dt>
        <dd className="text-sm font-semibold text-ink">{ticket.casting}</dd>
        <dd className="mt-1 text-xs text-ink-secondary">
          {ticket.venue} · 러닝타임 {ticket.runtime}
        </dd>
      </dl>

      <div className="rounded-md bg-surface p-4">
        <strong className="text-sm font-bold text-ink">
          양도 방식 · {ticket.delivery}
        </strong>
        <p className="mt-1 text-xs text-ink-secondary">{ticket.transferNote}</p>
      </div>

      {seller && <SellerCard seller={seller} />}

      <div className="rounded-md bg-surface p-4">
        <strong className="text-sm font-bold text-ink">
          공연이 가까워질수록 가격이 내려가요
        </strong>
        <p className="mt-1 text-xs text-ink-secondary">
          지금 가격으로 바로 구매하거나 목표가를 정해 자동구매를 걸 수 있어요. 목표가에 도달하기
          전에 다른 구매자가 먼저 구매하면 자동인하가 종료됩니다.
        </p>
      </div>

      <p className="flex items-start gap-2 rounded-md bg-green-soft p-3 text-xs text-ink">
        <ShieldIcon className="mt-0.5 size-5 shrink-0 text-brand-green" />
        <span>
          시작가가 <b className="font-bold">정가 {won(listing.startPrice)}</b>이고 아래로만
          움직여요. 구조적으로 정가를 넘을 수 없는 거래예요.
        </span>
      </p>

      <div className="rounded-md bg-green-soft p-4">
        <strong className="text-sm font-bold text-brand-green">양도 확인 후 정산</strong>
        <p className="mt-1 text-xs text-ink">
          결제된 돈은 판매자에게 바로 지급되지 않아요. 티켓을 수령하고 앱에서 수령확인을 눌러야
          KETIT이 판매자에게 정산해요. 기한 내 수령확인이 없으면 전액 환불해요.
        </p>
      </div>

      {/* 원본 `.reverse-actions two`. 이 라우트는 고정 액션바 여백(padBottom)이 없어 본문 안에 둔다. */}
      <div className="grid gap-2 sm:grid-cols-2">
        <Link
          to={`/reverse/new?listing=${listing.id}`}
          className="grid min-h-[52px] place-items-center rounded-md border border-line bg-surface text-sm font-bold text-ink"
        >
          목표가 자동구매
        </Link>
        <Link
          to={`/checkout/${ticket.id}`}
          className="grid min-h-[52px] place-items-center rounded-md bg-ink px-3 text-center text-sm font-bold text-surface"
        >
          지금 {won(listing.currentPrice)}에 구매
        </Link>
      </div>
    </>
  )
}
