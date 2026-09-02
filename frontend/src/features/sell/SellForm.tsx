import { MoneyInput } from '../../ui'
import { useState } from 'react'
import { CheckCircleIcon } from '../../AppShell/icons'
import {
  sellDutchDefaults,
  sellFormOptions,
  sessionBoards,
  sessionShowtime,
  settlementAccount,
  won,
  type Ticket,
} from '../../data/mockData'
import type { SellerListingDraft } from '../../data/store'

const field =
  'min-h-[44px] w-full rounded-md border border-line bg-surface px-3 text-base text-ink focus:border-green focus:outline-none'

const chipBase =
  'flex min-h-[44px] items-center justify-center rounded-sm border px-2 text-center text-xs font-bold transition-colors'

function Chip({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`${chipBase} ${
        active
          ? 'border-ink bg-ink text-surface'
          : 'border-line bg-surface text-ink hover:border-ink'
      }`}
    >
      {label}
    </button>
  )
}

/**
 * 원본 `.field-label`의 필수 표시 `*`. 색만으로 뜻을 전하지 않도록 보조기술에는
 * `(필수)`로 읽힌다 — 대비를 위해 오렌지 대신 green-deep을 쓴다.
 */
function Req() {
  return (
    <>
      <span aria-hidden="true" className="ml-0.5 font-bold text-green-deep">
        *
      </span>
      <span className="sr-only"> (필수)</span>
    </>
  )
}

function ChipGroup({
  label,
  cols,
  required,
  children,
}: {
  label: string
  cols: string
  required?: boolean
  children: React.ReactNode
}) {
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-1.5 text-sm font-semibold text-ink">
        {label}
        {required && <Req />}
      </legend>
      <div className={`grid gap-1.5 ${cols}`}>{children}</div>
    </fieldset>
  )
}

function Line({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-t border-line-subtle py-2.5 text-sm first:border-t-0">
      <span className="text-ink-secondary">{label}</span>
      <b className="text-right font-bold text-ink">{value}</b>
    </div>
  )
}

const numeric = (value: string) => Number(value.replace(/[^0-9]/g, ''))

/**
 * 원본 `sell-create` (4653). 판매 방식에 따라 가격 폼이 갈린다.
 *
 * **배송비 입력란은 없다** (ESCROW-AMT-002). 배송비는 플랫폼 상수이며
 * `sellFormOptions.deliveryMethods[].fee`가 정본이다 — 판매자가 정하면 정가 초과분을
 * 배송비에 숨길 수 있다.
 */
export default function SellForm({
  tickets,
  onSubmit,
}: {
  tickets: Ticket[]
  onSubmit: (draft: SellerListingDraft) => void
}) {
  const [ticketId, setTicketId] = useState(
    tickets.find((t) => t.id === 'laughs')?.id ?? tickets[0].id,
  )
  const ticket = tickets.find((t) => t.id === ticketId) ?? tickets[0]
  const board = sessionBoards[ticket.id]
  const [sessionId, setSessionId] = useState(ticket.sessionId)
  const [kind, setKind] = useState<'NORMAL' | 'DUTCH'>('NORMAL')

  const [quantityLabel, setQuantityLabel] = useState('2매')
  const [seatType, setSeatType] = useState(sellFormOptions.seatTypes[0])
  const [seatGrade, setSeatGrade] = useState(sellFormOptions.seatGrades[0])
  const [seatFloor, setSeatFloor] = useState('1층')
  const [seatZone, setSeatZone] = useState('B구역')
  const [seatRow, setSeatRow] = useState('2열')
  const [seatNumbers, setSeatNumbers] = useState('14번, 15번')
  const [attestAdjacent, setAttestAdjacent] = useState(true)

  const [normalPrice, setNormalPrice] = useState('180000')
  const [allowOffers, setAllowOffers] = useState(true)
  const [startPrice, setStartPrice] = useState(String(sellDutchDefaults.startPrice))
  const [floorPrice, setFloorPrice] = useState(String(sellDutchDefaults.floorPrice))
  const [stepLabel, setStepLabel] = useState(sellFormOptions.dropAmounts[1])
  const [intervalLabel, setIntervalLabel] = useState(sellFormOptions.dropIntervals[1])

  const [deliveryIds, setDeliveryIds] = useState<string[]>(['pin', 'meet'])
  const [error, setError] = useState('')

  const session = board?.sessions.find((s) => s.id === sessionId) ?? board?.sessions[0]
  const listPrice = ticket.listPrice
  const quantity = Number(quantityLabel.replace(/\D/g, '')) || 1
  const reserved = seatType === sellFormOptions.seatTypes[0]
  const adjacentAvailable = reserved && quantity >= 2

  const stepAmount = numeric(stepLabel)
  const start = numeric(startPrice)
  const floor = numeric(floorPrice)
  // 시뮬레이션은 순수 계산이다. 시계·타이머 없이 총 인하 횟수만 보여준다.
  const dropCount = stepAmount > 0 && start > floor ? Math.floor((start - floor) / stepAmount) : 0

  function pickTicket(id: string) {
    setTicketId(id)
    const next = tickets.find((t) => t.id === id)
    if (next) setSessionId(next.sessionId)
  }

  function toggleDelivery(id: string) {
    setDeliveryIds((prev) =>
      prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id],
    )
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (deliveryIds.length === 0) {
      setError('양도 / 배송 방식을 1개 이상 선택해주세요.')
      return
    }
    if (kind === 'NORMAL') {
      const price = numeric(normalPrice)
      if (!price) {
        setError('판매 단가를 1원 이상으로 입력해주세요.')
        return
      }
      if (price > listPrice) {
        setError(`판매가는 정가 ${won(listPrice)} 이하로만 등록할 수 있어요.`)
        return
      }
    } else {
      if (!start || !floor) {
        setError('시작가와 최저가를 1원 이상으로 입력해주세요.')
        return
      }
      if (start > listPrice) {
        setError(`시작가는 정가 ${won(listPrice)} 이하로만 등록할 수 있어요.`)
        return
      }
      if (floor > start) {
        setError('최저가는 시작가보다 높을 수 없어요.')
        return
      }
    }
    setError('')
    const subLabel = session
      ? `${sessionShowtime(session)} · ${session.dday}`
      : ticket.dateLabel
    // 좌석 세부는 폼이 유일한 출처다 — 판매 내역이 이 문자열을 그대로 그린다.
    const seatDetail = reserved
      ? `${seatGrade} ${seatFloor} ${seatZone} ${seatRow} ${seatNumbers}${
          adjacentAvailable && attestAdjacent ? ' · 연석 보증' : ''
        }`
      : `${seatGrade} ${seatZone} ${seatNumbers}`
    onSubmit({
      ticketId: ticket.id,
      kind,
      badge: kind === 'DUTCH' ? '실시간 인하 중' : '일반 판매',
      subLabel,
      seatDetail,
      // 더치 매물의 가격은 `reverse`가 갖는다 — 두 곳에 두면 갈라진다.
      ...(kind === 'NORMAL' ? { pricePerTicket: numeric(normalPrice) } : {}),
      reverse:
        kind === 'DUTCH'
          ? {
              sessionId: session?.id ?? ticket.sessionId,
              startPrice: start,
              currentPrice: start,
              nextPrice: Math.max(start - stepAmount, floor),
              floorPrice: floor,
              stepAmount,
              stepIntervalLabel: intervalLabel.replace('마다', ''),
              // 프로토타입에 시계가 없다. 남은 시간을 지어내지 않는다.
              nextDropLabel: '등록 직후 첫 인하 예정',
              endLabel: '공연 시작 시각',
            }
          : undefined,
    })
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <div>
        <strong className="text-base font-bold text-ink">판매 방식을 선택해주세요</strong>
        <p className="mt-1 text-sm text-ink-secondary">
          일반 판매는 정가 이하 고정가로 등록하며, 역경매(더치옥션)는 시간이 지날수록 가격이
          자동으로 내려가요. 모든 판매가는 정가를 초과할 수 없어요.
        </p>
      </div>

      {/* 원본 `.method-toggle` — 나란한 카드 2장. 라디오 점은 보이지 않고
          선택된 카드가 2px ink 테두리를 갖는다. */}
      <fieldset className="m-0 grid grid-cols-2 gap-2 border-0 p-0">
        <legend className="sr-only">판매 방식</legend>
        {sellFormOptions.saleTypes.map((type) => (
          <label
            key={type.id}
            className={`flex min-h-[44px] cursor-pointer flex-col gap-1 rounded-md border-2 p-3 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink ${
              kind === type.id ? 'border-ink bg-soft shadow-sm' : 'border-line bg-surface'
            }`}
          >
            <input
              type="radio"
              name="saleType"
              checked={kind === type.id}
              onChange={() => setKind(type.id)}
              className="sr-only"
            />
            <span className="text-sm font-bold text-ink">{type.title}</span>
            <span className="text-xs text-ink-secondary">{type.description}</span>
          </label>
        ))}
      </fieldset>

      {/* 원본 `.sell-preview` — 포스터 + 공연명 + 회차, 그리고 `공연 변경`. */}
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
            {ticket.venue} · {session ? sessionShowtime(session) : ticket.dateLabel}
          </span>
        </div>
        {/* 원본 `.edit-link` — 별도 셀렉트 블록이 아니라 카드 우측의 `공연 변경` 링크다.
            셀렉트는 그 링크 위에 투명하게 겹쳐 키보드·스크린리더에 그대로 남는다. */}
        <span className="relative shrink-0 rounded-sm focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
          <span
            aria-hidden="true"
            className="flex min-h-11 items-center px-2 text-xs font-bold text-green-deep"
          >
            공연 변경
          </span>
          <select
            aria-label="판매할 공연 (KOPIS 연동)"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            value={ticketId}
            onChange={(e) => pickTicket(e.target.value)}
          >
            {tickets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </span>
      </div>

      <div className="flex flex-col gap-4 rounded-md bg-surface p-4 shadow-sm">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-ink">공연 회차 일시
            <Req />
          </span>
          {/* 원본은 읽기 전용 굵은 텍스트 필드다 — 셀렉트도, `D-` 접미도 없다.
              회차는 공연 선택이 정한다. */}
          <input
            className={`${field} font-bold`}
            value={session ? sessionShowtime(session) : ticket.dateLabel}
            readOnly
          />
        </label>

        <ChipGroup label="판매 수량" cols="grid-cols-4" required>
          {sellFormOptions.quantities.map((q) => (
            <Chip
              key={q}
              label={q}
              active={quantityLabel === q}
              onClick={() => setQuantityLabel(q)}
            />
          ))}
        </ChipGroup>

        <ChipGroup label="좌석 형태" cols="grid-cols-2" required>
          {sellFormOptions.seatTypes.map((t) => (
            <Chip key={t} label={t} active={seatType === t} onClick={() => setSeatType(t)} />
          ))}
        </ChipGroup>

        <ChipGroup label="좌석 등급" cols="grid-cols-4" required>
          {sellFormOptions.seatGrades.map((g) => (
            <Chip
              key={g}
              label={g}
              active={seatGrade === g}
              onClick={() => setSeatGrade(g)}
            />
          ))}
        </ChipGroup>

        {reserved ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-ink">층</span>
                <input
                  className={field}
                  value={seatFloor}
                  onChange={(e) => setSeatFloor(e.target.value)}
                  placeholder="예: 1층"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-ink">구역</span>
                <input
                  className={field}
                  value={seatZone}
                  onChange={(e) => setSeatZone(e.target.value)}
                  placeholder="예: B구역"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-ink">열</span>
                <input
                  className={field}
                  value={seatRow}
                  onChange={(e) => setSeatRow(e.target.value)}
                  placeholder="예: 2열"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-ink">좌석 번호 (티켓당 1개)</span>
              <input
                className={field}
                value={seatNumbers}
                onChange={(e) => setSeatNumbers(e.target.value)}
                placeholder="예: 14, 15 (수량만큼 입력)"
              />
            </label>
            <label
              className={`flex min-h-[44px] items-start gap-2 rounded-sm border p-3 ${
                adjacentAvailable
                  ? 'border-green-line bg-green-soft'
                  : 'border-line bg-soft'
              }`}
            >
              <input
                type="checkbox"
                checked={adjacentAvailable && attestAdjacent}
                disabled={!adjacentAvailable}
                onChange={(e) => setAttestAdjacent(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-ink"
              />
              <span
                className={`text-xs font-bold ${
                  adjacentAvailable ? 'text-green-deep' : 'text-ink-secondary'
                }`}
              >
                [판매자 연석 보증] 같은 회차·층·구역·열의 붙어있는 연석임을 보증합니다.
                <span className="mt-0.5 block text-xs font-normal text-ink-secondary">
                  {adjacentAvailable
                    ? '허위 연석 판정 시 구매자 전액 환불 및 판매 제한 조치됩니다.'
                    : '지정석 2매 이상일 때만 보증할 수 있어요.'}
                </span>
              </span>
            </label>
          </>
        ) : (
          <>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-ink">구역</span>
              <input
                className={field}
                value={seatZone}
                onChange={(e) => setSeatZone(e.target.value)}
                placeholder="예: A구역"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-ink">입장 번호 (티켓당 1개)</span>
              <input
                className={field}
                value={seatNumbers}
                onChange={(e) => setSeatNumbers(e.target.value)}
                placeholder="예: 124번, 125번 (수량만큼 입력)"
              />
            </label>
            <p className="text-xs text-ink-secondary">
              스탠딩 티켓은 층/열 및 연석 보증을 적용하지 않습니다.
            </p>
          </>
        )}
      </div>

      {/* 원본 `.proof-card` — 강조 카드는 통째로 초록을 입는다(부분 채색 금지). */}
      <div className="rounded-md border border-green-line bg-green-soft p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <strong className="block text-sm font-bold text-green-deep">
              공식 정가 (KOPIS 연동)
            </strong>
            <span className="text-xs text-ink-secondary">
              공연예술통합전산망 정가 정보가 자동 적용되었어요
            </span>
          </div>
          <em className="flex shrink-0 items-center gap-1 rounded-pill border border-green-line bg-surface px-2 py-1 text-xs font-bold not-italic text-green-deep">
            <CheckCircleIcon className="h-3.5 w-3.5" />
            연동 완료
          </em>
        </div>
        <div className="mt-2.5 flex items-baseline justify-between gap-3 border-t border-green-line pt-2.5">
          <span className="text-xs font-bold text-ink-secondary">
            {seatGrade} 1매 정가 (구입가격 상한)
          </span>
          <b className="text-[15px] font-extrabold tracking-[-0.03em] tabular-nums text-green-deep">
            {won(listPrice)}
          </b>
        </div>
        <p className="mt-2 text-xs text-ink-secondary">
          개정 공연법에 따라{' '}
          <b className="font-bold text-green-deep">
            티켓 정가를 초과하는 판매가는 등록할 수 없습니다.
          </b>{' '}
          모든 가격은 {won(listPrice)} 이하로만 설정 가능합니다.
        </p>
      </div>

      {kind === 'NORMAL' ? (
        <div className="flex flex-col gap-3 rounded-md bg-surface p-4 shadow-sm">
          {/* 원본 `.form-row` — 라벨 왼쪽, 우측정렬 110px 필드, `원`은 필드 밖. */}
          <label className="flex min-h-[44px] items-center justify-between gap-3">
            <span className="text-sm font-semibold text-ink">
              1매당 판매 단가
              <Req />
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              <input
                type="text"
                inputMode="numeric"
                className="min-h-[44px] w-[110px] rounded-md border border-line bg-surface px-2 text-right text-base font-extrabold tabular-nums text-ink focus:border-green focus:outline-none"
                value={normalPrice ? Number(normalPrice).toLocaleString('ko-KR') : ''}
                onChange={(e) => setNormalPrice(e.target.value.replace(/\D/g, ''))}
              />
              <span className="text-sm font-bold text-ink">원</span>
            </span>
          </label>
          <label className="flex min-h-[44px] items-center justify-between gap-3 border-t border-line-subtle pt-3">
            <span>
              <span className="block text-sm font-semibold text-ink">가격제안 받기</span>
              <span className="block text-xs text-ink-secondary">
                채팅으로 구매자의 할인 제안을 받고 수락 시 10분 예약
              </span>
            </span>
            <input
              type="checkbox"
              checked={allowOffers}
              onChange={(e) => setAllowOffers(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-ink"
            />
          </label>
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-md bg-surface p-4 shadow-sm">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-ink">시작 단가 (상한)
            <Req />
          </span>
            <MoneyInput className={field} value={startPrice} onChange={setStartPrice} />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-ink">최저 단가 (하한가)</span>
            <MoneyInput className={field} value={floorPrice} onChange={setFloorPrice} />
          </label>
          <ChipGroup label="인하 금액 단위" cols="grid-cols-2 sm:grid-cols-4">
            {sellFormOptions.dropAmounts.map((a) => (
              <Chip
                key={a}
                label={a}
                active={stepLabel === a}
                onClick={() => setStepLabel(a)}
              />
            ))}
          </ChipGroup>
          <ChipGroup label="인하 주기" cols="grid-cols-2 sm:grid-cols-4">
            {sellFormOptions.dropIntervals.map((i) => (
              <Chip
                key={i}
                label={i}
                active={intervalLabel === i}
                onClick={() => setIntervalLabel(i)}
              />
            ))}
          </ChipGroup>
          <Line label="인하 시작 일시" value={sellDutchDefaults.startAtLabel} />
          <div className="rounded-sm bg-soft p-3">
            <strong className="text-xs font-bold text-ink">자동 인하 시뮬레이션</strong>
            <p className="mt-1 text-xs font-bold text-green-deep">
              {won(start)} ➔ 최저 {won(floor)} (총 {dropCount}회 인하)
            </p>
          </div>
        </div>
      )}

      {/* 양도 / 배송 방식. 배송비는 플랫폼 상수라 읽기 전용으로만 보여준다. */}
      <fieldset className="m-0 rounded-md border-0 bg-surface p-4 shadow-sm">
        <legend className="mb-2 text-sm font-semibold text-ink">
          양도 / 배송 방식 (1개 이상 선택)
          <Req />
        </legend>
        {/* 원본은 2×2 그리드다 — 세로 4행 스택이 아니다. */}
        <div className="grid grid-cols-2 gap-2">
          {sellFormOptions.deliveryMethods.map((m) => (
            <label
              key={m.id}
              className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-sm border border-line bg-soft px-3 text-xs font-bold text-ink"
            >
              <input
                type="checkbox"
                checked={deliveryIds.includes(m.id)}
                onChange={() => toggleDelivery(m.id)}
                className="h-4 w-4 shrink-0 accent-ink"
              />
              {m.label} ({m.fee === 0 ? '0원' : `+${won(m.fee)}`})
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink-secondary">
          배송/등기 선택 시 구매자 결제 시 플랫폼 표준 배송비 {won(3000)}이 자동 부과되며 판매자
          정산 시 전액 지급됩니다. 배송비는 플랫폼이 정하며 판매자가 바꿀 수 없어요.
        </p>
      </fieldset>

      {/* 원본 `.account-card` 2장 — 각각 우측에 pill 하나. 한 카드로 합치지 않는다. */}
      <div className="flex items-center justify-between gap-3 rounded-md border border-line bg-surface p-3.5">
        <div>
          <span className="block text-xs text-ink-secondary">GETIT 플랫폼 중개 수수료</span>
          <b className="mt-1 block text-xs font-extrabold text-green-deep">
            {sellDutchDefaults.platformFeeLabel}
          </b>
        </div>
        <em className="shrink-0 rounded-pill border border-green-line bg-green-soft px-2 py-1 text-xs font-extrabold not-italic text-green-deep">
          100% 정산
        </em>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-md border border-line bg-surface p-3.5">
        <div>
          <span className="block text-xs text-ink-secondary">정산계좌</span>
          <b className="mt-1 block text-xs font-extrabold text-ink">
            {settlementAccount.shortLabel}
          </b>
        </div>
        <em className="shrink-0 rounded-pill border border-green-line bg-green-soft px-2 py-1 text-xs font-extrabold not-italic text-green-deep">
          {settlementAccount.verifiedLabel}
        </em>
      </div>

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
        className="min-h-[52px] rounded-md bg-ink text-base font-bold text-surface transition-colors hover:bg-ink-secondary"
      >
        티켓 등록 완료하기
      </button>
    </form>
  )
}
