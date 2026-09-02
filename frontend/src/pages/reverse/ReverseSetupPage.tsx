import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { CheckCircleIcon } from '../../AppShell/icons'
import {
  paymentMethodLabel,
  sellersByTicket,
  sessionBoards,
  sessionShowtime,
  targetPayModeOptions,
  targetScopeNotes,
  won,
  type PayMode,
} from '../../data/mockData'
import { useStore } from '../../data/store'
import { MoneyInput } from '../../ui'
import SummaryLine from '../../features/reverse/SummaryLine'

const field =
  'min-h-[44px] w-full rounded-md border border-line bg-surface px-3 text-base text-ink focus:border-green focus:outline-none'

/**
 * 원본 `reverse-setup` (4948). 역경매 1건만 단독 감시하는 목표가 예약을 만든다.
 * 배송비는 티켓의 플랫폼 배송비를 그대로 쓴다 — 원본의 `0원 (모바일)`은 지류 티켓과
 * 모순이라 fixture 값(3,000원)이 이긴다.
 */
export default function ReverseSetupPage() {
  const [params] = useSearchParams()
  const { reverseListings, targetReservations, getTicket, addTargetReservation } = useStore()
  const navigate = useNavigate()

  const listing =
    reverseListings.find((l) => l.id === params.get('listing')) ?? reverseListings[0]
  const ticket = listing && getTicket(listing.ticketId)

  // 기본 목표가: 이 역경매에 이미 걸려 있던 예약이 있으면 그 값, 없으면 하한가.
  const [target, setTarget] = useState(
    String(
      targetReservations.find((t) => t.reverseListingId === listing?.id)?.targetPrice ??
        listing?.floorPrice ??
        0,
    ),
  )
  const [editing, setEditing] = useState(false)
  const [payMode, setPayMode] = useState<PayMode>('AUTO_PAY')
  const [error, setError] = useState('')

  if (!listing || !ticket) {
    return (
      <div className="mx-auto flex max-w-[640px] flex-col gap-4">
        <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">자동구매 설정</h1>
        <p className="rounded-md bg-surface p-4 text-sm text-ink-secondary">
          감시할 역경매 매물이 없어요.{' '}
          <Link to="/" className="font-bold text-green-deep underline">
            홈으로 돌아가기
          </Link>
        </p>
      </div>
    )
  }

  const session = sessionBoards[ticket.id]?.sessions.find((s) => s.id === listing.sessionId)
  const seller = sellersByTicket[ticket.id]
  const targetPrice = Number(target.replace(/[^0-9]/g, ''))
  const platformFee = 0
  // 예약이 만들어지기 전의 미리보기다. 저장된 총액은 store가 계산한다.
  const previewTotal = targetPrice + ticket.deliveryFee + platformFee

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!ticket || !listing) return
    if (!targetPrice) {
      setError('목표가를 1원 이상으로 입력해주세요.')
      return
    }
    if (targetPrice > listing.currentPrice) {
      setError(`목표가는 현재가 ${won(listing.currentPrice)} 이하로 입력해주세요.`)
      return
    }
    setError('')
    const reservation = addTargetReservation({
      reverseListingId: listing.id,
      targetPrice,
      payMode,
      quantityLabel: ticket.quantityLabel,
      deliveryFee: ticket.deliveryFee,
      platformFee,
      methodLabel: paymentMethodLabel,
      checklist: [
        '티켓 판매 중 · 정가 이하',
        `판매자 본인인증 · ★ ${seller?.trustScore ?? '—'} 확인`,
        'GETIT 에스크로 안전결제 적용',
        `${paymentMethodLabel} 결제 준비 완료`,
        `목표 가격 ${won(targetPrice)} 이하 대기 중`,
      ],
    })
    navigate(`/reverse/${reservation.id}`)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mx-auto flex max-w-[640px] flex-col gap-4">
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">자동구매 설정</h1>

      <div>
        <strong className="text-base font-bold text-ink">얼마가 되면 구매할까요?</strong>
        <p className="mt-1 text-sm text-ink-secondary">
          지금 보고 있는 이 역경매 티켓 1건만 감시하고, 목표가 이하가 되는 첫 시점에 구매를
          시도합니다.
        </p>
      </div>

      <div className="flex items-center gap-3 rounded-md bg-surface p-3 shadow-sm">
        <img
          src={ticket.poster}
          alt=""
          width={48}
          height={72}
          className="aspect-[2/3] h-[72px] w-12 shrink-0 rounded-sm object-cover"
        />
        <div className="min-w-0 flex-1">
          <strong className="block text-sm font-bold text-ink">{ticket.title}</strong>
          <span className="block text-xs text-ink-secondary">
            현재가 <b className="font-bold text-ink">{won(listing.currentPrice)}</b> ·{' '}
            {session ? sessionShowtime(session) : ticket.dateLabel}
          </span>
        </div>
        {/* 원본 `.auction-badge` — 초록이다. 오렌지는 마감임박·인하 중 전용. */}
        <span className="shrink-0 rounded-pill border border-green-line bg-green-soft px-2 py-1 text-xs font-extrabold text-green-deep">
          역경매
        </span>
      </div>

      {/* 원본 `.target-card` — 그룹 레이블 + 24px/900 대표 금액 + `금액 변경` 버튼.
          이 화면의 헤드라인 숫자이므로 평범한 입력 필드로 내리지 않는다. */}
      <div className="rounded-lg bg-surface p-4 shadow-sm">
        <span className="text-xs font-semibold text-ink-secondary">목표 구매가</span>
        <div className="mt-2 flex items-end justify-between gap-3">
          {editing ? (
            <div className="min-w-0 flex-1">
              {/* 필드 밖 `원`이 접근 가능한 이름에 섞이지 않도록 명시적으로 연결한다. */}
              <label htmlFor="reverse-target" className="sr-only">
                목표 구매가
              </label>
              <MoneyInput
                id="reverse-target"
                autoFocus
                className={field}
                value={target}
                onChange={setTarget}
              />
            </div>
          ) : (
            <b className="text-2xl font-black tracking-[-0.04em] tabular-nums text-ink">
              {won(targetPrice)}
            </b>
          )}
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="min-h-11 shrink-0 rounded-sm bg-soft px-3 text-xs font-extrabold text-ink"
          >
            {editing ? '입력 완료' : '금액 변경'}
          </button>
        </div>
        <p className="mt-2 text-xs text-ink-secondary">
          목표가 자체로 예약결제되는 것은 아니에요. 가격이 목표가 이하가 되는 첫 시점의{' '}
          <b className="font-bold text-ink">실제 현재가</b>로 결제합니다. 예:{' '}
          {won(listing.currentPrice)} → {won(listing.nextPrice)}으로 내려가 처음 조건을 충족하면{' '}
          {won(listing.nextPrice)}에 구매해요.
        </p>
      </div>

      {/* 원본 `.authority-option` — 페이지 바탕 위 흰 옵션 카드. 카드 안 회색 채움 행이 아니다. */}
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-sm font-bold text-ink">목표가 도달 시</legend>
        <div className="flex flex-col gap-2.5">
          {targetPayModeOptions.map((option) => (
            <label
              key={option.id}
              className={`flex min-h-[44px] cursor-pointer items-start gap-3 rounded-md border-2 p-3 ${
                payMode === option.id
                  ? 'border-ink bg-surface shadow-sm'
                  : 'border-line bg-surface'
              }`}
            >
              <input
                type="radio"
                name="targetPayMode"
                value={option.id}
                checked={payMode === option.id}
                onChange={() => setPayMode(option.id)}
                className="mt-0.5 size-[19px] shrink-0 accent-ink"
              />
              <span>
                <span className="block text-sm font-bold text-ink">{option.title}</span>
                <span className="block text-xs text-ink-secondary">{option.description}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="rounded-md bg-surface p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-bold text-ink">예약구매 권한 범위</h2>
        <ul className="flex flex-col gap-2">
          {targetScopeNotes.map((note) => (
            <li key={note} className="flex items-start gap-2 text-xs text-ink">
              <CheckCircleIcon className="mt-0.5 size-4 shrink-0 text-green-deep" />
              {note}
            </li>
          ))}
        </ul>
      </div>

      {/* 원본 `.setup-total` — 결제 요약은 통째로 초록을 입고, 초록 글자는 합계 하나뿐이다. */}
      <div className="rounded-md border border-green-line bg-green-soft p-4">
        <SummaryLine tinted label="티켓 목표 상한가" value={won(targetPrice)} />
        <SummaryLine
          tinted
          label="배송비"
          value={`${won(ticket.deliveryFee)} (${ticket.delivery})`}
        />
        <SummaryLine tinted label="플랫폼 수수료" value="0원 (무료)" />
        <SummaryLine tinted label="결제수단" value={paymentMethodLabel} />
        <SummaryLine tinted label="최대 총 결제금액" value={won(previewTotal)} total />
      </div>

      <p className="rounded-md bg-soft p-3 text-xs text-ink-secondary">
        같은 목표가를 기다리는 구매자가 있을 수 있어요. 목표가에 도달하면 선착순으로 안전결제가
        진행되며, 공연이 시작되면 예약구매는 자동 해제돼요.
      </p>

      {error && (
        <p
          role="alert"
          className="rounded-md bg-orange-soft px-4 py-3 text-sm font-semibold text-ink"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        className="min-h-[52px] rounded-md bg-ink px-3 text-base font-bold text-surface transition-colors hover:bg-ink-secondary"
      >
        {won(targetPrice)}에 목표가 예약구매 걸기
      </button>
    </form>
  )
}
