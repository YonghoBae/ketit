import { useState } from 'react'
import {
  agentFormOptions,
  paymentMethodLabel,
  posterForTitle,
  shortSessionLabel,
  tickets,
  won,
  type AgentDraft,
  type PayMode,
} from '../../data/mockData'
import { ShieldIcon } from '../../AppShell/icons'
import { useBackBarTitle } from '../../AppShell/backBarTitle'

/**
 * 좌석 유형 옵션 값(`지정석 (RESERVED)`)에는 매물 어휘가 붙어 있다. 값은 조건 비교에
 * 그대로 쓰이므로 고정이고, **화면에 나가는 레이블만** 괄호 안 raw enum을 떼어낸다.
 * 대문자 enum만 지우므로 `지정석 (좌석 번호)` 같은 한국어 주석은 살아남는다.
 */
const seatLabel = (value: string) => value.replace(/\s*\([A-Z_]+\)/g, '')

/** 원본 `.authority-option` 두 갈래. 설정 단계와 검토 단계가 같은 목록을 쓴다. */
const payModes = [
  {
    value: 'AUTO_PAY' as const,
    label: '자동 결제',
    hint: '조건 충족 매물 발견 즉시 등록 카드로 자동 승인',
  },
  {
    value: 'NOTIFY_ONLY' as const,
    label: '알림 전용',
    hint: '매칭 시 알림만 보내고 직접 결제',
  },
]

/** 원본 `.authority-option` — 흰 카드, 선택 시 2px ink 테두리 + 패딩 1px 축소. */
function payModeCard(selected: boolean) {
  return `flex min-h-[44px] items-start gap-3 rounded-md bg-surface ${
    selected ? 'border-2 border-ink p-3 shadow-sm' : 'border border-line p-[13px]'
  }`
}

function PayModeChoice({
  value,
  onChange,
}: {
  value: PayMode
  onChange: (mode: PayMode) => void
}) {
  return (
    <>
      {payModes.map((mode) => (
        <label key={mode.value} className={payModeCard(value === mode.value)}>
          <input
            type="radio"
            name="payMode"
            value={mode.value}
            checked={value === mode.value}
            onChange={() => onChange(mode.value)}
            className="mt-0.5 h-[19px] w-[19px] shrink-0 accent-ink"
          />
          <span>
            <span className="block text-xs font-extrabold text-ink">{mode.label}</span>
            <span className="mt-1 block text-xs leading-relaxed text-ink-secondary">
              {mode.hint}
            </span>
          </span>
        </label>
      ))}
    </>
  )
}

/** 검토 단계는 이미 고른 한 갈래만 보여준다 (원본 agent-review 4478). */
function PayModeSelected({ value }: { value: PayMode }) {
  const mode = payModes.find((m) => m.value === value)!
  return (
    <div className={payModeCard(true)}>
      <span
        aria-hidden="true"
        className="mt-0.5 grid h-[19px] w-[19px] shrink-0 place-items-center rounded-pill border-2 border-ink"
      >
        <span className="h-2.5 w-2.5 rounded-pill bg-ink" />
      </span>
      <span>
        <span className="block text-xs font-extrabold text-ink">{mode.label}</span>
        <span className="mt-1 block text-xs leading-relaxed text-ink-secondary">{mode.hint}</span>
      </span>
    </div>
  )
}

const field =
  'min-h-[44px] rounded-md border border-line bg-surface px-3 text-base text-ink focus:border-green focus:outline-none'

const chipBase =
  'flex min-h-[44px] items-center justify-center gap-1 rounded-sm border px-2 text-center text-xs font-bold transition-colors'
const chipOn = 'border-ink bg-ink text-surface'
const chipOff = 'border-line bg-surface text-ink hover:border-ink'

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
      className={`${chipBase} ${active ? chipOn : chipOff}`}
    >
      {label}
    </button>
  )
}

function ChipGroup({
  label,
  cols,
  children,
}: {
  label: string
  /** 없으면 children이 격자 없이 그대로 놓인다 (좌석 형태 및 등급처럼 2행일 때). */
  cols?: string
  children: React.ReactNode
}) {
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-1.5 text-sm font-semibold text-ink">{label}</legend>
      {cols ? <div className={`grid gap-1.5 ${cols}`}>{children}</div> : children}
    </fieldset>
  )
}

/** 조건 카드의 행. `tone`으로 한도 카드(초록 강조 카드)에서도 같은 조판을 쓴다. */
function Row({
  label,
  value,
  tone = 'border-line-subtle text-ink-secondary',
  valueTone = 'text-ink',
}: {
  label: string
  value: string
  tone?: string
  valueTone?: string
}) {
  return (
    <div
      className={`flex items-start justify-between gap-4 border-t py-2.5 text-sm first:border-t-0 ${tone}`}
    >
      <span>{label}</span>
      <b className={`text-right font-bold ${valueTone}`}>{value}</b>
    </div>
  )
}

/** 한도 카드 안의 행 — 카드가 통째로 초록이라 행도 초록 계열이다. */
const greenRow = { tone: 'border-green-line text-green-deep', valueTone: 'text-green-deep' }

export default function AgentForm({
  onSubmit,
}: {
  onSubmit: (draft: AgentDraft) => void
}) {
  // 원본 agent-form-create는 공연명이 채워진 채로 열린다 (4340). 빈 값으로 열면
  // 바로 아래 `공연명을 입력해주세요.` 가드에 걸려 검토 단계로 갈 수가 없다.
  const [title, setTitle] = useState(tickets[0].title)
  // 원본 agent-form-create 기본값: 8/25 · 8/27 두 회차, 2매 (4353·4366).
  const [sessions, setSessions] = useState<string[]>(agentFormOptions.sessions.slice(0, 2))
  const [quantityLabel, setQuantityLabel] = useState('2매')
  const [seatType, setSeatType] = useState(agentFormOptions.seatTypes[0])
  const [seatGrade, setSeatGrade] = useState('VIP석 / R석')
  const [requireAdjacent, setRequireAdjacent] = useState(true)
  const [maxPrice, setMaxPrice] = useState('150000')
  const [trustScore, setTrustScore] = useState(agentFormOptions.trustScores[2])
  // 원본은 만료 조건이 고정 한 줄이라 선택 상태가 없다.
  const expiry = agentFormOptions.expiries[0]
  const [payMode, setPayMode] = useState<PayMode>('AUTO_PAY')
  const [error, setError] = useState('')
  const [review, setReview] = useState<AgentDraft | null>(null)

  // 검토 단계에서는 백바 제목이 원본 agent-review (4446)의 `예약구매 조건 확정`이다.
  useBackBarTitle(review ? '예약구매 조건 확정' : null)

  const reserved = seatType === agentFormOptions.seatTypes[0]
  const quantity = Number(quantityLabel.replace(/\D/g, '')) || 1
  // 연석 보증은 지정석 2매 이상에서만 의미가 있다 (원본 4390 주석).
  const adjacentAvailable = reserved && quantity >= 2
  const adjacent = adjacentAvailable && requireAdjacent

  function toggleSession(value: string) {
    setSessions((prev) =>
      prev.includes(value) ? prev.filter((s) => s !== value) : [...prev, value],
    )
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) {
      setError('공연명을 입력해주세요.')
      return
    }
    const price = Number(maxPrice)
    if (!Number.isFinite(price) || price <= 0) {
      setError('상한가를 1원 이상으로 입력해주세요.')
      return
    }
    setError('')
    setReview({
      title: title.trim(),
      sessions,
      quantityLabel,
      seatType,
      seatGrade,
      requireAdjacent: adjacent,
      maxPrice: price,
      trustScore,
      expiry,
      payMode,
    })
  }

  if (review) {
    const reviewQuantity = Number(review.quantityLabel.replace(/\D/g, '')) || 1
    const limit = won(review.maxPrice * reviewQuantity)
    return (
      <section className="flex flex-col gap-4" aria-labelledby="agent-review-heading">
        <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">
          예약구매 조건 확정
        </h1>
        <div>
          <h2 id="agent-review-heading" className="text-base font-bold text-ink">
            이 조건으로 티켓 예약구매를 등록할까요?
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            설정하신 모든 조건을 만족하고 정가 이하인 안전 매물만 탐색하여 선착순 자동
            결제해요.
          </p>
        </div>

        <div className="rounded-md bg-surface p-4 shadow-sm">
          {/* 원본 `.condition-product` — 48x72 썸네일 | 공연명 + 공연장 · 회차 | 조건 변경. */}
          <div className="mb-1 flex items-center gap-3">
            <img
              src={posterForTitle(review.title)}
              alt=""
              width={48}
              height={72}
              className="h-[72px] w-12 shrink-0 rounded-sm object-cover"
            />
            <div className="min-w-0 flex-1">
              <strong className="block text-base font-bold text-ink">{review.title}</strong>
              <span className="text-xs text-ink-secondary">
                {tickets.find((t) => t.title === review.title)?.venue ?? 'KOPIS 연동 공연장'} ·{' '}
                {shortSessionLabel(review.sessions)} 회차
              </span>
            </div>
            <button
              type="button"
              onClick={() => setReview(null)}
              className="min-h-[44px] shrink-0 rounded-sm px-3 text-sm font-bold text-green-deep underline"
            >
              조건 변경
            </button>
          </div>
          {/* 회차는 바로 위 제품 헤더 부제에 있다 — 같은 사실을 두 번 쓰지 않는다. */}
          <Row label="최대 희망 단가" value={`${won(review.maxPrice)} 이하`} />
          <Row
            label="좌석 유형 · 등급"
            value={`${seatLabel(review.seatType)} · ${review.seatGrade}`}
          />
          <Row
            label="구매 수량"
            value={
              review.requireAdjacent
                ? `${review.quantityLabel} 연석 보증 필수`
                : review.quantityLabel
            }
          />
          <Row label="최소 판매자 평점" value={review.trustScore} />
          <Row label="예약구매 만료" value={review.expiry} />
        </div>

        {/* 원본 `.authority` — h3는 바탕 위, 그 아래 이미 고른 한 갈래만 선다. */}
        <section>
          <h3 className="mb-2.5 text-sm font-extrabold text-ink">구매 권한 설정</h3>
          <PayModeSelected value={review.payMode} />
        </section>

        {/* 원본 `.limit-card` — 통째로 초록인 강조 카드. 방패 문구도 이 안에 든다. */}
        <div className="rounded-md border border-green-line bg-green-soft p-3.5">
          <Row {...greenRow} label={`티켓 상한가 (${review.quantityLabel})`} value={limit} />
          <Row {...greenRow} label="배송비" value="0원 (모바일 전달)" />
          <Row {...greenRow} label="플랫폼 수수료" value="0원 (무료)" />
          <div className="flex items-center justify-between gap-4 border-t border-green-line py-2.5 text-sm text-green-deep">
            <span>결제수단</span>
            <span className="flex items-center gap-1.5">
              <span className="rounded-sm bg-ink px-1.5 py-0.5 text-[10px] font-extrabold tracking-[0.04em] text-surface">
                SSAFY
              </span>
              <b className="font-bold text-green-deep">{paymentMethodLabel}</b>
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-4 border-t border-green-line pt-2.5 text-sm font-extrabold text-green-deep">
            <span>최대 결제 승인 한도</span>
            <b className="text-base font-black tabular-nums">{limit}</b>
          </div>
          <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-green-deep">
            <ShieldIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            개정 공연법을 준수하며 정가 이하 매물만 자동 매칭됩니다. 결제 대금은 에스크로로 안전
            보관됩니다.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSubmit(review)}
          className="min-h-[52px] rounded-md bg-ink text-base font-bold text-surface transition-colors hover:bg-ink-secondary"
        >
          이 조건으로 예약구매 등록하기
        </button>
        <p className="text-center text-xs text-ink-secondary">
          언제든 조건을 수정하거나 예약구매를 일시 중지할 수 있어요.
        </p>
      </section>
    )
  }

  return (
    <>
      {/* 모바일에서는 백바가 같은 제목을 이미 보여준다 (AppShell chromeByRoute). */}
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">예약구매 조건 설정</h1>
      <div>
        <strong className="text-base font-bold text-ink">
          원하는 티켓의 상세 조건을 설정해주세요
        </strong>
        <p className="mt-1 text-sm text-ink-secondary">
          설정한 조건을 100% 충족하는 티켓이 등록되면 선착순 자동 결제 또는 알림으로 즉시
          매칭돼요.
        </p>
      </div>
      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex flex-col gap-4"
      >
        {/* 원본 `.settings-card`는 만료 조건에서 끝난다. 권한 설정·CTA는 이 밖이다. */}
        <div className="flex flex-col gap-3.5 rounded-md border border-line bg-surface p-4 shadow-sm">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-ink">공연명 (KOPIS 연동)</span>
          <input
            className={field}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="예: 지킬앤하이드"
          />
        </label>

        <ChipGroup label="희망 회차 (복수 선택 가능)" cols="grid-cols-2">
          {agentFormOptions.sessions.map((s) => (
            <Chip
              key={s}
              label={s}
              active={sessions.includes(s)}
              onClick={() => toggleSession(s)}
            />
          ))}
        </ChipGroup>

        <ChipGroup label="구매 수량" cols="grid-cols-4">
          {agentFormOptions.quantities.map((q) => (
            <Chip
              key={q}
              label={q}
              active={quantityLabel === q}
              onClick={() => setQuantityLabel(q)}
            />
          ))}
        </ChipGroup>

        {/* 원본은 한 레이블 아래 형태 2열 · 등급 3열 두 행이다 (4374). */}
        <ChipGroup label="좌석 형태 및 등급">
          <div className="mb-1.5 grid grid-cols-2 gap-1.5">
            {agentFormOptions.seatTypes.map((t) => (
              <Chip
                key={t}
                label={seatLabel(t)}
                active={seatType === t}
                onClick={() => setSeatType(t)}
              />
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {agentFormOptions.seatGrades.map((g) => (
              <Chip key={g} label={g} active={seatGrade === g} onClick={() => setSeatGrade(g)} />
            ))}
          </div>
        </ChipGroup>

        <label
          className={`flex min-h-[44px] items-center gap-2 rounded-sm border px-3 ${
            adjacentAvailable
              ? 'border-green-line bg-green-soft'
              : 'border-line bg-soft'
          }`}
        >
          <input
            type="checkbox"
            checked={adjacent}
            disabled={!adjacentAvailable}
            onChange={(e) => setRequireAdjacent(e.target.checked)}
            className="h-4 w-4 accent-ink"
          />
          <span
            className={`text-xs font-bold ${
              adjacentAvailable ? 'text-green-deep' : 'text-ink-secondary'
            }`}
          >
            판매자 연석 보증 필수{adjacentAvailable ? ` (${quantityLabel} 연석)` : ' (지정석 2매 이상)'}
          </span>
        </label>

        <div className="flex flex-col gap-1.5">
          {/* `원` 배지가 label 안에 있으면 접근 가능한 이름에 섞인다 — 명시적 연결로 둔다. */}
          <label htmlFor="agent-max-price" className="text-sm font-semibold text-ink">
            최대 희망 단가 (1매당 상한선)
          </label>
          {/* 금액은 앱 전체가 콤마 표기다. 상태에는 숫자만 담고 표시만 포맷한다. */}
          <span className="relative flex">
            <input
              id="agent-max-price"
              className={`${field} w-full pr-9 tabular-nums`}
              type="text"
              inputMode="numeric"
              aria-describedby="max-price-hint"
              value={maxPrice ? Number(maxPrice).toLocaleString('ko-KR') : ''}
              onChange={(e) => setMaxPrice(e.target.value.replace(/\D/g, ''))}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-base text-ink-secondary"
            >
              원
            </span>
          </span>
          <span id="max-price-hint" className="text-xs text-ink-secondary">
            정가 이하 금액만 등록할 수 있어요.
          </span>
        </div>

        <ChipGroup label="최소 판매자 신뢰점수 (trust_score)" cols="grid-cols-4">
          {agentFormOptions.trustScores.map((t) => (
            <Chip key={t} label={t} active={trustScore === t} onClick={() => setTrustScore(t)} />
          ))}
        </ChipGroup>

        {/* 원본은 만료 조건이 선택지가 아니라 읽기 전용 한 줄이다 (4416). */}
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-ink">예약구매 만료 조건</span>
          <input className={`${field} bg-soft`} value={expiry} readOnly />
        </label>
        </div>

        {/* 원본 `.authority` — 설정 카드 밖, 페이지 바탕 위에 놓인다 (4420). */}
        <section>
          <h3 className="mb-2.5 text-sm font-extrabold text-ink">구매 및 결제 방식 (권한 설정)</h3>
          <div className="flex flex-col gap-2">
            <PayModeChoice value={payMode} onChange={setPayMode} />
          </div>
        </section>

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
          구매 조건 검토하기
        </button>
      </form>
    </>
  )
}
