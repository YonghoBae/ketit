import { performanceTitle } from '../features/market/performanceTitle'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { CheckCircleIcon, ShieldIcon } from '../AppShell/icons'
import {
  discountPct,
  sellersByTicket,
  sessionBoards,
  sessionShowtime,
  won,
} from '../data/mockData'
import { useStore } from '../data/store'
import DetailActionBar from '../features/ticket/DetailActionBar'
import PriceBreakdown from '../features/ticket/PriceBreakdown'
import RoundPicker from '../features/ticket/RoundPicker'
import SellerCard from '../features/ticket/SellerCard'

/** 원본 detail `.meet-guard` 문구 그대로. */
/** 원본 detail `.transfer` 칩의 두 번째 줄. */
const transferHints: Record<string, string> = {
  '공식 양도': '예매처 링크',
  '직접 수령': '현장에서 앱 양도',
  '실물 배송': '등기 발송',
}

const safetyNotes = [
  ['대금은 공연 시작 후 안전하게 정산돼요.', '문제가 발생하면 문제 신고를 통해 정산이 보류됩니다.'],
  ['앱 외부 송금은 금지돼요.', 'KETIT 에스크로 결제만 법적 보호를 받습니다.'],
  ['직접 수령 시', '공연장 매표소 앞을 권장해요. 위치와 시각이 기록돼요.'],
]

export default function TicketDetailPage() {
  const { ticketId } = useParams()
  const { getTicket } = useStore()
  const navigate = useNavigate()
  const ticket = getTicket(ticketId ?? '')
  // 표시 전용 로컬 state — 가격·주문에 영향을 주지 않는다.
  const [delivery, setDelivery] = useState(0)
  const [sessionId, setSessionId] = useState(ticket?.sessionId ?? '')

  if (!ticket) return <Navigate to="/" replace />

  const board = sessionBoards[ticket.id]
  const session = board?.sessions.find((s) => s.id === sessionId)
  // 어느 회차를 골라도 원본 `.showtime` 표기 — `8/25(월) 19:30` + D-day 배지.
  const showtime = session ? sessionShowtime(session) : ticket.dateLabel
  const dday = session ? session.dday : ticket.dday
  const seller = sellersByTicket[ticket.id]
  const total = ticket.price + ticket.deliveryFee
  // 주문은 체크아웃 화면의 승인 버튼에서만 만들어진다 (원본 payment 3944).
  const purchase = () => navigate(`/checkout/${ticket.id}`)

  return (
    <div className="flex flex-col gap-5">
      {/* 백바가 모바일 상단에서 같은 제목을 이미 보여준다. 데스크톱은 종전 그대로. */}
      <h1 className="sr-only">티켓 상세</h1>
      <Link to="/tickets/7101/offers" className="rounded-md border border-line bg-surface p-3 text-center text-sm font-bold">가격제안 미리보기 (별도 예시 매물)</Link>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[320px_1fr]">
        {/* 1. 포스터 히어로 — 모바일은 같은 이미지를 블러 배경으로 깐다.
            md:contents 로 데스크톱에서는 래퍼가 사라져 기존 2열 그리드 그대로다. */}
        <div className="relative -mx-4 grid h-[268px] place-items-center overflow-hidden bg-ink md:contents">
          <div
            aria-hidden="true"
            className="absolute inset-0 scale-125 bg-cover bg-center opacity-45 blur-xl md:hidden"
            style={{ backgroundImage: `url(${ticket.poster})` }}
          />
          <img
            src={ticket.poster}
            alt=""
            width={320}
            height={440}
            className="relative aspect-[2/3] w-[152px] rounded-md object-cover shadow-md md:w-full"
          />
        </div>

        <div className="flex flex-col gap-4">
          {/* 2. 무엇을 사는가 — 제목·일시·가격이 회차 선택보다 먼저 온다.
              가격이 화면 한참 아래(§7 상세)에만 있으면 첫 화면에서 값을 알 수 없다. */}
          <div>
            <h2 className="text-xl font-bold text-ink">{performanceTitle(ticket.title, ticket.venue)}</h2>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-secondary">
              {showtime}
              <span className="rounded-pill bg-orange-soft px-2 py-0.5 text-xs font-bold text-ink">
                {dday}
              </span>
            </p>
            <p className="mt-3 text-sm text-ink-secondary line-through">
              정가 {won(ticket.listPrice)}
            </p>
            <p className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-ink">{won(ticket.price)}</span>
              <span className="text-sm font-bold text-green-deep">
                {`-${discountPct(ticket.listPrice, ticket.price)}%`}
              </span>
            </p>
          </div>

          {/* 3. 회차 선택 */}
          {board && (
            <RoundPicker board={board} selected={sessionId} onSelect={setSessionId} />
          )}

          {/* 4. 공연 정보 */}
          <dl className="grid grid-cols-3 gap-2">
            {[
              ['공연장', ticket.venue],
              ['러닝타임', ticket.runtime],
              ['관람등급', ticket.ageRating],
            ].map(([label, value]) => (
              <div key={label} className="rounded-md bg-soft p-3">
                <dt className="text-xs text-ink-secondary">{label}</dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">{value}</dd>
              </div>
            ))}
          </dl>

          {/* 5. 좌석 · 캐스팅 */}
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
              선택한 회차의 확정 캐스팅이며, 공연사 사정으로 변경될 수 있어요.
            </dd>
          </dl>

          {/* 6. 양도 방식 선택 */}
          <section aria-labelledby="delivery-title" className="flex flex-col gap-2">
            <h3 id="delivery-title" className="text-base font-bold text-ink">
              양도 방식
            </h3>
            <div className="flex gap-2">
              {ticket.deliveryOptions.map((option, i) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={i === delivery}
                  onClick={() => setDelivery(i)}
                  className={`flex min-h-[52px] flex-1 flex-col items-center justify-center rounded-md border-2 px-3 py-1.5 text-sm ${
                    i === delivery
                      ? 'border-green-deep bg-green-soft font-extrabold text-ink'
                      : 'border-line bg-surface font-semibold text-ink'
                  }`}
                >
                  {option}
                  {transferHints[option] && (
                    <span className="text-xs font-normal text-ink-secondary">
                      {transferHints[option]}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <p className="text-xs text-ink-secondary">{ticket.transferNote}</p>
          </section>

          {/* 7. 안전 안내 · 정가 상한 고지 */}
          <section aria-labelledby="safety-title" className="flex flex-col gap-3">
            <h3 id="safety-title" className="sr-only">
              안전 거래 안내
            </h3>
            <div className="flex gap-2 rounded-md bg-green-soft p-3">
              <ShieldIcon className="mt-0.5 size-5 shrink-0 text-green-deep" />
              <p className="text-xs text-ink">
                정가 {won(ticket.listPrice)}보다 {won(ticket.listPrice - ticket.price)} 낮아요. 개정
                공연법에 따라 결제 총액은 정가를 초과할 수 없습니다.
              </p>
            </div>
            <ul className="flex flex-col gap-2 rounded-md bg-soft p-3">
              {safetyNotes.map(([lead, rest]) => (
                <li key={lead} className="flex gap-2">
                  <CheckCircleIcon className="mt-0.5 size-4 shrink-0 text-green-deep" />
                  <span className="text-xs text-ink">
                    <b className="font-bold">{lead}</b> {rest}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* 8. 가격 상세 */}
          <PriceBreakdown
            listPrice={ticket.listPrice}
            price={ticket.price}
            deliveryFee={ticket.deliveryFee}
            deliveryLabel={ticket.delivery}
          />

          {/* 9. 판매자 */}
          {seller && <SellerCard seller={seller} />}

          {/* 데스크톱 인라인 CTA — 모바일에서는 아래 고정 액션바가 대신한다. */}
          <button
            type="button"
            onClick={purchase}
            className="hidden min-h-[52px] rounded-md bg-ink text-base font-bold text-surface transition-opacity hover:opacity-90 md:block"
          >
            안전결제로 구매하기
          </button>
          {/* 원본 `.protection` — 제목 + 설명 한 블록. */}
          <div className="rounded-md bg-green-soft p-4">
            <strong className="text-sm font-bold text-green-deep">
              KETIT 에스크로 안전결제
            </strong>
            <p className="mt-1 text-xs text-ink">
              결제 대금은 KETIT 에스크로가 보관하며, 구매확정 시 판매자에게 정산돼요.
            </p>
          </div>
        </div>
      </div>

      {/* 10. 하단 고정 액션바 (모바일 전용) */}
      <DetailActionBar amount={total} onPurchase={purchase} />
    </div>
  )
}
