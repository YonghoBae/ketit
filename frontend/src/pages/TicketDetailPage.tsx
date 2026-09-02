import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { CheckCircleIcon, ShieldIcon } from '../AppShell/icons'
import { sellersByTicket, sessionBoards, sessionShowtime, won } from '../data/mockData'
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
  ['앱 외부 송금은 금지돼요.', 'GETIT 에스크로 결제만 법적 보호를 받습니다.'],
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
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">티켓 상세</h1>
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
            className="relative aspect-[2/3] w-[152px] rounded-md object-cover shadow-md md:aspect-[8/11] md:w-full"
          />
        </div>

        <div className="flex flex-col gap-4">
          {/* 2. 회차 선택 */}
          {board && (
            <RoundPicker board={board} selected={sessionId} onSelect={setSessionId} />
          )}

          {/* 3. 공연 정보 — 원본 `.rule-box`는 흰 카드 3개다. 회색 채움 블록이 아니다. */}
          <dl className="grid grid-cols-3 gap-2">
            {[
              ['공연장', ticket.venue],
              ['러닝타임', ticket.runtime],
              ['관람등급', ticket.ageRating],
            ].map(([label, value]) => (
              <div key={label} className="rounded-md border border-line bg-surface p-3">
                <dt className="text-xs text-ink-secondary">{label}</dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">{value}</dd>
              </div>
            ))}
          </dl>

          {/* 원본 `.detail` — 제목부터 안전결제 안내까지가 끊기지 않는 흰 표면 하나이고,
              안쪽 블록은 카드가 아니라 hairline 구분선으로 나뉜다. 본문이 페이지 바탕
              위에 그대로 놓이지 않게 하는 것도 이 표면의 몫이다. */}
          <div className="-mx-4 flex flex-col gap-4 bg-surface px-4 py-4 md:mx-0 md:rounded-md md:border md:border-line md:px-5 md:shadow-sm">
            {/* 4. 제목 — 원본은 공연정보 3칸 아래에 온다. */}
            <div>
              <h2 className="text-xl font-bold text-ink">{ticket.title}</h2>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-secondary">
                {showtime}
                <span className="rounded-pill bg-orange-soft px-2 py-0.5 text-xs font-bold text-ink">
                  {dday}
                </span>
              </p>
            </div>

            {/* 5. 좌석 — 원본 `.seat-card`는 1px 테두리 안에서 `gap:1px`가 세로 칸 구분선이 된다. */}
            <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-md border border-line bg-line">
              {[
                ['좌석등급', ticket.seatGrade],
                ['구역 · 열', ticket.seatDetail],
                ['매수', ticket.quantityLabel],
              ].map(([label, value]) => (
                <div key={label} className="bg-surface p-3">
                  <dt className="text-xs text-ink-secondary">{label}</dt>
                  <dd className="mt-1 text-sm font-semibold text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            {/* 6. 캐스팅 — 원본 `.info`. 제목 + 본문 + 주석이 흰 표면 위에 놓인다. */}
            <section aria-labelledby="casting-title" className="border-t border-line pt-4">
              <h3 id="casting-title" className="text-sm font-bold text-ink">
                캐스팅
              </h3>
              <p className="mt-2 text-sm text-ink">{ticket.casting}</p>
              <p className="mt-1 text-xs text-ink-secondary">
                선택한 회차의 확정 캐스팅이며, 공연사 사정으로 변경될 수 있어요.
              </p>
            </section>

            {/* 7. 가격 분해 · 결제 총액 — 원본은 안내·양도보다 앞이다. */}
            <section aria-labelledby="price-title" className="border-t border-line pt-4">
              <h3 id="price-title" className="sr-only">
                가격 상세
              </h3>
              <PriceBreakdown
                listPrice={ticket.listPrice}
                price={ticket.price}
                deliveryFee={ticket.deliveryFee}
                deliveryLabel={ticket.delivery}
              />
              {/* 원본 `.cap-bar` — 정가 상한 고지는 결제 총액 바로 아래에 붙는다. */}
              <div className="mt-3 flex gap-2 rounded-sm border border-green-line bg-green-soft p-2.5">
                <ShieldIcon className="mt-0.5 size-4 shrink-0 text-green-deep" />
                <p className="text-xs text-ink">
                  정가 {won(ticket.listPrice)}보다 {won(ticket.listPrice - ticket.price)} 낮아요.
                  개정 공연법에 따라 결제 총액은 정가를 초과할 수 없습니다.
                </p>
              </div>
            </section>

            {/* 8. 양도 방식 · 안전 거래 안내 — 원본 `.info`. 본문이 흰 표면 위에 흐른다. */}
            <section aria-labelledby="delivery-title" className="border-t border-line pt-4">
              <h3 id="delivery-title" className="mb-2 text-sm font-bold text-ink">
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
                        ? 'border-ink bg-soft font-extrabold text-ink'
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
              <p className="mt-2.5 text-sm leading-relaxed text-ink">{ticket.transferNote}</p>

              {/* 원본 `.meet-guard` — 같은 흰 표면 위, 구분선 하나로 나뉜다. */}
              <h4 id="safety-title" className="sr-only">
                안전 거래 안내
              </h4>
              <ul
                aria-labelledby="safety-title"
                className="mt-3 flex flex-col gap-2 border-t border-line-subtle pt-3"
              >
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

            {/* 9. 판매자 */}
            {seller && <SellerCard seller={seller} />}

            {/* 데스크톱 인라인 CTA — 모바일에서는 아래 고정 액션바가 대신한다. */}
            <button
              type="button"
              onClick={purchase}
              className="hidden min-h-[52px] rounded-md bg-ink text-base font-bold text-surface transition-colors hover:bg-ink-secondary md:block"
            >
              안전결제로 구매하기
            </button>
            {/* 원본 `.protection` — 제목 + 설명 한 블록. */}
            <div className="rounded-md border border-green-line bg-green-soft p-4">
              <strong className="text-sm font-bold text-green-deep">
                GETIT 에스크로 안전결제
              </strong>
              <p className="mt-1 text-xs text-ink">
                결제 대금은 GETIT 에스크로가 보관하며, 구매확정 시 판매자에게 정산돼요.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 9. 하단 고정 액션바 (모바일 전용) */}
      <DetailActionBar amount={total} onPurchase={purchase} />
    </div>
  )
}
