import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { won } from '../../data/mockData'
import { issuer } from './paymentMethod'
import TicketTear from '../market/TicketTear'

/** 원본 `.settings-card` 공통 표면. */
export const cardClass = 'rounded-md border border-line bg-surface p-4 shadow-sm'

/** 원본에는 clock 심볼이 있으나 공용 `icons.tsx`에는 없어 여기 둔다. */
export function ClockIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  )
}

/**
 * 원본 `.badge-auction`(더치) / `.badge-safe`(안전결제) / 무배지(직접 수령).
 * 색은 배지 문구에서 파생한다 — 목록마다 다시 정하면 갈라진다.
 */
export function Badge({ label }: { label: string }) {
  const tone =
    label === '실시간 인하 중'
      ? 'bg-orange-soft text-ink'
      : label === '직접 수령'
        ? 'bg-soft text-ink-secondary'
        : 'bg-green-soft text-green-deep'
  return <span className={`rounded-pill px-2 py-0.5 text-xs font-semibold ${tone}`}>{label}</span>
}

/**
 * 켜짐·꺼짐 두 상태만 있는 상태 배지. 타임라인 단계·에이전트 활성·카드 사용 가능·
 * 계좌 인증이 전부 같은 모양이라 다섯 군데가 각자 다시 쓰고 있었다.
 * 문구에서 색을 끌어내는 `Badge`와 달리 이쪽은 호출자가 참·거짓을 넘긴다.
 */
export function StatusPill({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span
      className={`shrink-0 rounded-pill px-2 py-0.5 text-xs font-semibold ${
        on ? 'bg-green-soft text-green-deep' : 'bg-soft text-ink-secondary'
      }`}
    >
      {children}
    </span>
  )
}

/**
 * 목록에서 카드를 알아보게 하는 카드사 로고. 로고 SVG가 이미 카드 모양 타일(38 × 24)로
 * 그려져 있어 따로 카드 틀을 만들지 않는다. 손으로 만든 색 타일보다 알아보기 쉽다.
 * 모르는 카드사는 로고가 없으므로 이름 두 글자로 떨어진다 — 목록에 없는 코드가 와도
 * 줄 모양이 무너지지 않는다.
 * 로고는 장식이다(alt=""). 카드사 이름은 바로 옆 줄에 글자로 있다.
 */
export function CardFace({ issuerCode, dimmed = false }: { issuerCode: string; dimmed?: boolean }) {
  const { name, logo } = issuer(issuerCode)
  const dim = dimmed ? 'opacity-50 grayscale' : ''
  if (!logo) {
    return (
      <span aria-hidden="true" className={`flex h-12 w-[76px] shrink-0 items-center justify-center rounded-sm border border-line bg-soft text-xs font-bold text-ink-secondary ${dim}`}>
        {name.slice(0, 4)}
      </span>
    )
  }
  return <img src={`/payment/issuers/${logo}.svg`} alt="" width={76} height={48} className={`h-12 w-[76px] shrink-0 rounded-sm ${dim}`} />
}

export type DealCardProps = {
  poster: string
  title: string
  badge: string
  /** 배지 줄 오른쪽 (하트 버튼 · 상태 어휘). */
  aside?: ReactNode
  price: number
  /** 있으면 원본 더치 표기(현재가 + 다음 인하가)로 그린다. */
  nextPrice?: number
  sub?: string
  to?: string
}

/**
 * 원본 `.kream-deal-card`. wishlist · recent-viewed · purchase-history ·
 * sales-history 네 목록이 같은 줄 모양을 쓴다.
 */
export function DealCard({ poster, title, badge, aside, price, nextPrice, sub, to }: DealCardProps) {
  return (
    <article className="relative flex gap-3 rounded-md bg-surface p-3 transition-transform hover:-translate-y-0.5">
      <img
        src={poster}
        alt=""
        width={320}
        height={440}
        className="-my-3 -ml-3 w-[76px] shrink-0 self-stretch rounded-l-md object-cover"
      />
      <TicketTear />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <Badge label={badge} />
          {/* z-10 — 아래 제목 링크의 stretched ::before 위에 떠 있어야 하트가 눌린다. */}
          {aside && <span className="relative z-10">{aside}</span>}
        </div>
        {/* 제목 링크가 카드 전체를 덮는다(stretched link) — 하트 버튼을 링크 안에
            중첩하지 않으면서 링크 이름은 제목 하나로 유지하기 위한 것이다. */}
        <h3 className="truncate text-base font-bold text-ink">
          {to ? (
            <Link to={to} className="before:absolute before:inset-0 before:rounded-md">
              {title}
            </Link>
          ) : (
            title
          )}
        </h3>
        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-2 gap-y-1">
          <div>
            {nextPrice !== undefined && (
              <span className="block text-xs text-ink-secondary">현재가</span>
            )}
            <strong className="text-lg font-bold text-ink">{won(price)}</strong>
          </div>
          {nextPrice !== undefined ? (
            <span className="text-xs font-semibold text-green-deep">↓ 다음 {won(nextPrice)}</span>
          ) : (
            sub && <span className="text-xs text-ink-secondary">{sub}</span>
          )}
        </div>
      </div>
    </article>
  )
}

/**
 * 원본 `.wish-heart-btn`. 채워진 상태는 `wishlist` 소속 여부에서만 파생한다 —
 * 원본은 recent-viewed에서 하트 상태를 따로 하드코딩해 관심목록과 어긋나 있었다.
 */
export function HeartButton({
  title,
  active,
  onToggle,
}: {
  title: string
  active: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={active}
      aria-label={`${title} ${active ? '찜 해제' : '찜하기'}`}
      className={`-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-pill ${
        active ? 'text-green-deep' : 'text-ink-secondary'
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        width={20}
        height={20}
        fill={active ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={1.7}
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.9-8.6a5.5 5.5 0 0 0-.1-7.8z" />
      </svg>
    </button>
  )
}

export type Tab = { id: string; label: string; count: number }

/** 원본 `.kream-line-tab`. 카운트는 배열에서 계산해 넘긴다 — 하드코딩 금지. */
export function TabBar({
  tabs,
  active,
  onSelect,
}: {
  tabs: Tab[]
  active: string
  onSelect: (id: string) => void
}) {
  return (
    <div className="mb-3 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-pressed={t.id === active}
          onClick={() => onSelect(t.id)}
          className={`min-h-[44px] shrink-0 border-b-2 px-3 text-sm font-semibold ${
            t.id === active
              ? 'border-green-deep text-green-deep'
              : 'border-transparent text-ink-secondary'
          }`}
        >
          {t.label} <span className="font-bold">{t.count}</span>
        </button>
      ))}
    </div>
  )
}

/** 원본 `.kream-menu-group` / `.kream-menu-item`. */
export function MenuGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-3">
      <h2 className="mb-2 px-1 text-xs font-bold text-ink-secondary">{title}</h2>
      <div className="divide-y divide-line-subtle overflow-hidden rounded-md bg-surface shadow-sm">
        {children}
      </div>
    </section>
  )
}

export function MenuItem({
  icon,
  label,
  value,
  to,
}: {
  icon: ReactNode
  label: string
  value: string
  to: string
}) {
  return (
    <Link to={to} className="flex min-h-[52px] items-center gap-3 px-4 py-3">
      <span className="shrink-0 text-ink-secondary">{icon}</span>
      <span className="shrink-0 text-sm font-semibold text-ink">{label}</span>
      <span className="ml-auto truncate text-xs text-ink-secondary">{value} ›</span>
    </Link>
  )
}

/**
 * 빈 목록 표면. MY 밖(마켓·검색·예약구매)에서도 쓴다 — 목록마다 다시 그리면
 * 문구도 나가는 길도 갈라진다.
 *
 * 일러스트는 두지 않는다. 손으로 그린 장식 SVG는 5개 목록에 각각 필요해지고
 * 유지가 안 된다. 제목 + 다음 행동이 빈 화면이 해야 할 일의 전부다.
 */
export function EmptyNote({
  children,
  hint,
  action,
}: {
  children: ReactNode
  /** 왜 비었는지 한 줄. 자명하면 생략한다. */
  hint?: string
  /** 나가는 길. 화면에 이미 같은 행동의 버튼이 있으면 생략한다. */
  action?: { label: string; to: string }
}) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-md bg-surface px-6 py-10 text-center shadow-sm">
      <p className="text-base font-bold text-ink">{children}</p>
      {hint && <p className="text-xs text-ink-secondary">{hint}</p>}
      {action && (
        <Link
          to={action.to}
          className="mt-3 flex min-h-[44px] items-center rounded-md border border-line px-4 text-sm font-bold text-ink"
        >
          {action.label}
        </Link>
      )}
    </div>
  )
}

/**
 * 지금 붙일 백엔드가 없어 못 하는 동작. 조용히 아무 일도 안 하는 컨트롤 대신
 * 왜 지금 안 되는지 말한다.
 */
export function BackendPendingButton({
  label,
  note,
  className = 'flex min-h-[44px] w-full items-center px-4 py-3 text-left text-sm font-semibold text-ink',
}: {
  label: string
  note: string
  className?: string
}) {
  const [shown, setShown] = useState(false)
  return (
    <div>
      <button type="button" onClick={() => setShown(true)} className={className}>
        {label}
      </button>
      {shown && (
        <p role="status" className="px-4 pb-3 text-xs leading-relaxed text-ink-secondary">
          {note}
        </p>
      )}
    </div>
  )
}
