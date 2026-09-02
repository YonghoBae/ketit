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
import { ClockIcon } from '../../AppShell/icons'
import SellerCard from '../../features/ticket/SellerCard'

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
    <div className="mx-auto flex max-w-[640px] flex-col gap-4">
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">역경매 티켓</h1>

      {!listing || !ticket ? (
        <p className="rounded-md bg-surface p-4 text-sm text-ink-secondary">
          진행 중인 역경매를 찾을 수 없어요.{' '}
          <Link to="/" className="font-bold text-green-deep underline">
            홈으로 돌아가기
          </Link>
        </p>
      ) : (
        <ReverseDetailBody listing={listing} ticket={ticket} />
      )}
    </div>
  )
}

/** 원본 `.transfer`의 두 칸. 라벨은 `ticket.deliveryOptions` 어휘와 같아야 한다. */
const transferModes = [
  { label: '직접 수령', hint: '공연장 현장' },
  { label: '실물 배송', hint: '등기 우편' },
]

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
  // 지원하는 양도 방식 중 첫 칸이 선택 카드다.
  const supported = transferModes.find((m) => ticket.deliveryOptions.includes(m.label))?.label

  return (
    <>
      {/* 원본 `.hero.poster-hero` — ink 바탕 + 같은 포스터를 블러한 풀블리드 백드롭. */}
      <div className="relative -mx-4 grid h-[268px] place-items-center overflow-hidden bg-ink">
        <div
          aria-hidden="true"
          className="absolute inset-0 scale-125 bg-cover bg-center opacity-45 blur-xl"
          style={{ backgroundImage: `url(${ticket.poster})` }}
        />
        <img
          src={ticket.poster}
          alt=""
          width={160}
          height={240}
          className="relative aspect-[2/3] w-[152px] rounded-md object-cover shadow-md"
        />
      </div>

      {/* 원본 `.reverse-panel` — 강조 가격 카드는 통째로 초록을 입는다. */}
      <section className="rounded-lg border border-green-line bg-green-soft p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* 진행 중 상태 pill은 초록 고정 — 오렌지는 마감임박 전용이다. */}
          <span className="flex items-center gap-1 rounded-pill border border-green-line bg-surface px-2 py-1 text-xs font-extrabold text-green-deep">
            <ClockIcon className="h-3 w-3" />
            역경매 진행 중
          </span>
          <span className="text-xs font-semibold text-ink-secondary">
            시작가 {won(listing.startPrice)} (정가)
          </span>
        </div>
        <p className="mt-3 text-xs font-semibold text-ink-secondary">현재가</p>
        <p className="text-[28px] font-extrabold tracking-[-0.04em] tabular-nums text-ink">
          {won(listing.currentPrice)}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
          정가에서 {won(dropped)} 내려왔어요.{' '}
          <b className="font-bold text-ink">
            공연이 시작될 때까지 최저가격을 향해 자동으로 내려가요.
          </b>
        </p>
        {/* 카드 안 카드를 만들지 않는다 — green-line 구분선으로 나눈다. */}
        <dl className="mt-3 flex justify-between gap-4 border-t border-green-line pt-3">
          <div>
            <dt className="text-xs font-semibold text-ink-secondary">다음 가격</dt>
            <dd className="mt-0.5 text-sm font-extrabold tabular-nums text-green-deep">
              {won(listing.nextPrice)}
            </dd>
          </div>
          <div className="text-right">
            <dt className="text-xs font-semibold text-ink-secondary">자동 인하까지</dt>
            <dd className="mt-0.5 text-sm font-extrabold tabular-nums text-green-deep">
              {listing.nextDropLabel}
            </dd>
          </div>
        </dl>
      </section>

      {/* 원본 `.rule-box` — 통계 칸은 민무늬 흰 카드다(회색 채움 금지). */}
      <dl className="grid grid-cols-3 gap-2">
        {[
          ['인하 금액', won(listing.stepAmount)],
          ['가격 인하 주기', listing.stepIntervalLabel],
          ['인하 종료', listing.endLabel],
        ].map(([label, value]) => (
          <div key={label} className="rounded-md border border-line bg-surface p-3">
            <dt className="text-xs font-semibold text-ink-secondary">{label}</dt>
            <dd className="mt-1 text-sm font-extrabold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <div>
        <h2 className="text-xl font-bold text-ink">{ticket.title}</h2>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-secondary">
          {session ? sessionShowtime(session) : ticket.dateLabel}
          {/* 원본 `.dday` — 민무늬 굵은 글씨. 오렌지 판은 마감임박 전용이다. */}
          <span className="text-xs font-extrabold tabular-nums text-ink">
            {session ? session.dday : ticket.dday}
          </span>
        </p>
      </div>

      <dl className="grid grid-cols-3 gap-3 rounded-md bg-surface p-4">
        {[
          ['좌석등급', ticket.seatGrade],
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

      {/* 원본 `.transfer` — 양도 방식은 설명 문단만이 아니라 선택 카드 2장으로 보인다.
          매물이 실제로 지원하는 방식만 강조하고 나머지는 흐린 카드다. */}
      <div className="rounded-md bg-surface p-4">
        <strong className="text-sm font-bold text-ink">
          양도 방식 · {ticket.delivery}
        </strong>
        <ul className="mt-2.5 flex items-stretch gap-2">
          {transferModes.map((mode) => {
            const on = ticket.deliveryOptions.includes(mode.label)
            // 원본은 지원하는 방식 중 첫 칸만 선택 카드다 — 선택은 2px ink 테두리.
            const selected = on && mode.label === supported
            return (
              <li
                key={mode.label}
                className={`flex-1 rounded-sm text-center ${
                  selected
                    ? 'border-2 border-ink bg-soft p-[9px]'
                    : `border border-line bg-surface p-2.5 ${on ? '' : 'opacity-60'}`
                }`}
              >
                <strong className="block text-xs font-extrabold text-ink">{mode.label}</strong>
                <em className="mt-1 block text-xs font-semibold not-italic text-ink-secondary">
                  {mode.hint}
                </em>
              </li>
            )
          })}
        </ul>
        <p className="mt-2.5 text-xs text-ink-secondary">{ticket.transferNote}</p>
      </div>

      {seller && <SellerCard seller={seller} />}

      <div className="rounded-md bg-surface p-4">
        <strong className="text-sm font-bold text-ink">
          공연이 가까워질수록 가격이 내려가요
        </strong>
        <p className="mt-1 text-xs text-ink-secondary">
          지금 가격으로 바로 구매하거나 목표가를 정해 자동구매를 걸 수 있어요. 목표가에 도달하기
          전에 다른 구매자가 먼저 구매하면 역경매가 종료됩니다.
        </p>
      </div>

      <p className="flex items-start gap-2 rounded-md bg-green-soft p-3 text-xs text-ink">
        <ShieldIcon className="mt-0.5 size-5 shrink-0 text-green-deep" />
        <span>
          시작가가 <b className="font-bold">정가 {won(listing.startPrice)}</b>이고 아래로만
          움직여요. 구조적으로 정가를 넘을 수 없는 거래예요.
        </span>
      </p>

      <div className="rounded-md bg-green-soft p-4">
        <strong className="text-sm font-bold text-green-deep">양도 확인 후 정산</strong>
        <p className="mt-1 text-xs text-ink">
          결제된 돈은 판매자에게 바로 지급되지 않아요. 티켓을 수령하고 앱에서 수령확인을 눌러야
          GETIT이 판매자에게 정산해요. 기한 내 수령확인이 없으면 전액 환불해요.
        </p>
      </div>

      {/* 원본 `.reverse-actions two`. 이 라우트는 고정 액션바 여백(padBottom)이 없어 본문 안에 둔다. */}
      <div className="grid grid-cols-[1fr_1.35fr] gap-2.5">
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
