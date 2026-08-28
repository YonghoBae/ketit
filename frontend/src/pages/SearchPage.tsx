import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { SearchIcon } from '../AppShell/icons'
import {
  discountPct,
  searchCopy,
  searchFilterChips,
  searchResults,
  won,
  type SearchResult,
} from '../data/mockData'
import { useStore } from '../data/store'

const categories = ['전체', '콘서트', '뮤지컬'] as const

/** 회차 칩이 거르는 회차는 칩 fixture가 갖는다 — 여기 다시 쓰지 않는다. */
const sessionChipId = searchFilterChips.find((c) => c.id === 'session')?.sessionId

/** 원본 search (4016)의 챗봇 변환 필터 칩. 켜진 칩 = 적용된 조건이다. */
const chipFilters: Record<string, (r: SearchResult) => boolean> = {
  session: (r) => r.sessionId === sessionChipId,
  seat: (r) => r.seatLabel.startsWith('R석'),
  adjacent: (r) => r.adjacentGuaranteed,
  mobile: (r) => r.noteLabel.includes('모바일'),
}

export default function SearchPage() {
  const { tickets } = useStore()
  const [params, setParams] = useSearchParams()
  const [chips, setChips] = useState(
    () => new Set(searchFilterChips.filter((c) => c.defaultOn).map((c) => c.id)),
  )
  const q = params.get('q') ?? ''
  const category = params.get('category') ?? ''

  // URL이 진실 원본 — 마켓 홈과 같은 규칙(`{ replace: true }`)이다.
  const next = (patch: Record<string, string>) => {
    const merged = { ...(q ? { q } : {}), ...(category ? { category } : {}), ...patch }
    return Object.fromEntries(Object.entries(merged).filter(([, v]) => v))
  }

  const needle = q.trim().toLowerCase()
  const rows = searchResults
    .flatMap((result) => {
      const ticket = tickets.find((t) => t.id === result.ticketId)
      return ticket ? [{ result, ticket }] : []
    })
    .filter(({ result, ticket }) => {
      if (category && ticket.category !== category) return false
      if (
        needle &&
        ![ticket.title, result.castingLabel, result.seatLabel].some((s) =>
          s.toLowerCase().includes(needle),
        )
      )
        return false
      return [...chips].every((id) => chipFilters[id]?.(result) ?? true)
    })
  if (chips.has('sort-price')) rows.sort((a, b) => a.result.price - b.result.price)

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">검색 · AI 필터</h1>

      {/* 원본 `.search-head` */}
      <label className="flex items-center gap-2 rounded-md border border-line bg-surface px-3">
        <SearchIcon className="size-5 shrink-0 text-ink-secondary" />
        <span className="sr-only">공연 검색</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setParams(next({ q: e.target.value }), { replace: true })}
          placeholder={searchCopy.placeholder}
          aria-label="공연 검색"
          className="min-h-[44px] w-full bg-transparent text-base text-ink placeholder:text-ink-secondary focus:outline-none"
        />
      </label>
      {!q && (
        <button
          type="button"
          onClick={() => setParams(next({ q: searchCopy.defaultQuery }), { replace: true })}
          className="min-h-[44px] self-start rounded-pill border border-line bg-surface px-4 text-sm font-semibold text-ink"
        >
          추천 검색어 · {searchCopy.defaultQuery}
        </button>
      )}

      <div
        className="flex gap-1 rounded-pill border border-line bg-soft p-1"
        role="group"
        aria-label="카테고리"
      >
        {categories.map((c) => {
          const value = c === '전체' ? '' : c
          const active = value === category
          return (
            <button
              key={c}
              type="button"
              aria-pressed={active}
              onClick={() => setParams(next({ category: value }), { replace: true })}
              className={`min-h-[44px] flex-1 rounded-pill text-sm ${
                active
                  ? 'bg-surface font-bold text-ink shadow-sm'
                  : 'font-semibold text-ink-secondary'
              }`}
            >
              {c}
            </button>
          )
        })}
      </div>

      {/* 원본 `.filter-row` — 챗봇이 자연어를 바꿔놓은 조건 칩 (SRCH-BOT-009) */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="AI 변환 필터">
        {searchFilterChips.map((chip) => {
          const on = chips.has(chip.id)
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={on}
              onClick={() =>
                setChips((prev) => {
                  const nextChips = new Set(prev)
                  if (on) nextChips.delete(chip.id)
                  else nextChips.add(chip.id)
                  return nextChips
                })
              }
              className={`min-h-[44px] rounded-pill border px-3.5 text-sm ${
                on
                  ? 'border-green-deep bg-green-soft font-bold text-green-deep'
                  : 'border-line bg-surface font-semibold text-ink-secondary'
              }`}
            >
              {chip.label}
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-extrabold text-ink">검색 결과 {rows.length}건</h2>
        {chips.has('sort-price') && (
          <p className="text-xs font-bold text-green-deep">{searchCopy.sortLabel}</p>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="rounded-md bg-surface p-8 text-center text-sm text-ink-secondary">
          {q ? `'${q}' 검색 결과가 없어요.` : '조건에 맞는 매물이 없어요.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map(({ result, ticket }) => (
            <li key={result.id}>
              {/* 더치 매물은 자기 역경매 상세로, 그 밖은 공연 상세로 간다. */}
              <Link
                to={
                  result.reverseListingId
                    ? `/reverse/listings/${result.reverseListingId}`
                    : `/tickets/${ticket.id}`
                }
                className="flex gap-3 rounded-md bg-surface p-3 shadow-sm transition-shadow hover:shadow-md"
              >
                <img
                  src={ticket.poster}
                  alt=""
                  width={320}
                  height={440}
                  className="aspect-[2/3] w-20 shrink-0 self-start rounded-sm object-cover"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-ink">{ticket.title}</h3>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    {ticket.dateLabel} · {ticket.dday}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-secondary">{result.castingLabel}</p>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    {result.seatLabel}
                    {result.adjacentGuaranteed && ' · 2매 연석 보증'}
                  </p>
                  <p className="mt-1 text-base font-bold text-ink">
                    {result.dutch ? `현재 ${won(result.price)}` : won(result.price)}
                  </p>
                  <p className="text-xs text-ink-secondary">
                    정가 {won(ticket.listPrice)}{' '}
                    <span className="text-green-deep">
                      -{discountPct(ticket.listPrice, result.price)}%
                    </span>
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-pill px-2 py-0.5 text-xs font-semibold ${
                        result.dutch
                          ? 'bg-orange-soft text-ink'
                          : 'bg-green-soft text-green-deep'
                      }`}
                    >
                      {result.dutch ? '실시간 인하' : '안전결제'}
                    </span>
                    <span className="text-xs text-ink-secondary">{result.noteLabel}</span>
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {/* 원본 `.agent-shortcut` */}
      <section className="flex flex-col gap-3 rounded-md border border-green-line bg-green-soft p-4">
        <div>
          <strong className="text-sm font-bold text-ink">{searchCopy.emptyTitle}</strong>
          <p className="mt-1 text-xs leading-relaxed text-ink">{searchCopy.emptyBody}</p>
        </div>
        <Link
          to="/agents/new"
          className="flex min-h-[48px] items-center justify-center rounded-md bg-green-deep text-sm font-bold text-surface transition-colors hover:bg-green"
        >
          {searchCopy.emptyCta}
        </Link>
      </section>
    </div>
  )
}
