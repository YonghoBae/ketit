import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  discountPct,
  searchCopy,
  searchFilterChips,
  searchResults,
  won,
  type SearchResult,
} from '../data/mockData'
import { useStore } from '../data/store'
import CategoryTabs from '../features/market/CategoryTabs'
import SearchField from '../features/market/SearchField'
import TicketTear from '../features/market/TicketTear'
import { EmptyNote } from '../features/my/ui'
import { useListingSearch } from '../api/useListingSearch'
import ApiListingCard from '../features/market/ApiListingCard'
import { USE_REAL_API } from '../config/runtime'
import { ErrorState, LoadingState } from '../features/common/AsyncState'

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
  const api = useListingSearch({
    keyword: q || undefined,
    seatTypes: chips.has('seat') ? ['RESERVED'] : undefined,
    seatGrades: chips.has('seat') ? ['R'] : undefined,
    adjacentOnly: chips.has('adjacent') || undefined,
    deliveryMethods: chips.has('mobile') ? ['PIN'] : undefined,
    sort: 'PRICE_ASC',
    limit: 40,
  }, USE_REAL_API && q.trim().length > 0)
  const apiRows = api.items.filter((item) => !category || item.performance.genre === category)

  // URL이 진실 원본 — 마켓 홈과 같은 규칙(`{ replace: true }`)이다.
  const next = (patch: Record<string, string>) => {
    const merged = { ...(q ? { q } : {}), ...(category ? { category } : {}), ...patch }
    return Object.fromEntries(Object.entries(merged).filter(([, v]) => v))
  }

  const needle = q.trim().toLowerCase()
  // SRCH-BOT-009: 칩과 결과는 챗봇 응답으로 함께 돌아온다. 검색어가 없으면
  // 응답이 없는 것이므로 칩도 결과도 그리지 않는다. 켜둔 칩 상태 자체는
  // 남겨두어 검색어를 지웠다 다시 넣어도 조건이 유지된다.
  const searched = needle.length > 0
  const tokens = needle.split(/\s+/).filter(Boolean)
  const rows = !searched ? [] : searchResults
    .flatMap((result) => {
      const ticket = tickets.find((t) => t.id === result.ticketId)
      return ticket ? [{ result, ticket }] : []
    })
    .filter(({ result, ticket }) => {
      if (category && ticket.category !== category) return false
      // 자연어 문장을 통째로 부분일치시키면 앱 자신의 추천 검색어
      // (`뮤지컬 지킬앤하이드 R석 2연석`)조차 0건이 된다 — 어떤 필드에도 그
      // 문장이 통째로 들어있지 않다. 토큰 단위로 하나라도 걸리면 후보로 두고,
      // 좁히는 일은 칩이 한다 (SRCH-BOT-008: 칩과 필터가 같은 검색을 쓴다).
      if (
        tokens.length &&
        !tokens.some((t) =>
          [ticket.title, result.castingLabel, result.seatLabel].some((s) =>
            s.toLowerCase().includes(t),
          ),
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
      <SearchField
        value={q}
        onChange={(v) => setParams(next({ q: v }), { replace: true })}
        placeholder={searchCopy.placeholder}
      />

      <CategoryTabs
        value={category}
        onChange={(v) => setParams(next({ category: v }), { replace: true })}
      />

      {!searched && (
        <div className="flex flex-col items-start gap-3 rounded-md bg-surface px-5 py-8 shadow-sm">
          <div>
            <p className="text-base font-bold text-ink">무엇을 찾으세요?</p>
            <p className="mt-1 text-xs text-ink-secondary">
              문장으로 적으면 조건으로 바꿔 드려요. 바꾼 조건은 아래에서 하나씩 끌 수 있어요.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setParams(next({ q: searchCopy.defaultQuery }), { replace: true })}
            className="min-h-[44px] rounded-pill border border-line bg-surface px-4 text-sm font-semibold text-ink"
          >
            {searchCopy.defaultQuery}
          </button>
        </div>
      )}

      {/* 원본 `.filter-row` — 챗봇이 자연어를 바꿔놓은 조건 칩 (SRCH-BOT-009).
          어디서 왔는지 밝히지 않으면 저절로 생긴 것처럼 보인다. */}
      {searched && (
        <div>
          <p className="mb-2 text-xs font-bold text-ink-secondary">
            이렇게 이해했어요 · 눌러서 끄고 켤 수 있어요
          </p>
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
        </div>
      )}

      {searched && (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-extrabold text-ink">검색 결과 {USE_REAL_API ? apiRows.length : rows.length}건</h2>
          {chips.has('sort-price') && (
            <p className="text-xs font-bold text-green-deep">{searchCopy.sortLabel}</p>
          )}
        </div>
      )}

      {searched && USE_REAL_API && api.loading ? (
        <LoadingState message="검색 결과를 불러오는 중이에요." />
      ) : searched && USE_REAL_API && api.error ? (
        <ErrorState error={api.error} title="검색 결과를 불러오지 못했어요." />
      ) : searched && (USE_REAL_API ? apiRows.length === 0 : rows.length === 0) ? (
        <EmptyNote hint="필터를 줄이거나, 아래에서 이 조건을 예약구매로 걸어두세요.">
          {`'${q}' 검색 결과가 없어요`}
        </EmptyNote>
      ) : USE_REAL_API ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {apiRows.map((item) => <ApiListingCard key={item.listingId} item={item} />)}
        </div>
      ) : (
        <ul className="flex flex-col gap-6">
          {rows.map(({ result, ticket }) => (
            <li key={result.id}>
              {/* 더치 매물은 자기 역경매 상세로, 그 밖은 공연 상세로 간다. */}
              <Link
                to={
                  result.reverseListingId
                    ? `/reverse/listings/${result.reverseListingId}`
                    : `/tickets/${ticket.id}`
                }
                className="flex gap-3 rounded-md bg-surface p-3 transition-transform hover:-translate-y-0.5"
              >
                <img
                  src={ticket.poster}
                  alt=""
                  width={320}
                  height={440}
                  className="-my-3 -ml-3 w-24 shrink-0 self-stretch rounded-l-md object-cover"
                />
                <TicketTear />
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-ink">{ticket.title}</h3>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    {ticket.dateLabel} · {ticket.dday}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-secondary">{result.castingLabel}</p>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    {result.seatLabel}
                    {result.adjacentGuaranteed && ' · 2매 연석 보증'}
                  </p>
                  <p className="mt-1 text-lg font-bold text-ink">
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
          className="flex min-h-[48px] items-center justify-center rounded-md bg-ink text-sm font-bold text-surface transition-opacity hover:opacity-90"
        >
          {searchCopy.emptyCta}
        </Link>
      </section>
    </div>
  )
}
