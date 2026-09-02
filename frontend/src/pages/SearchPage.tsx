import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ClockIcon, SearchIcon, ShieldIcon } from '../AppShell/icons'
import {
  discountPct,
  searchCopy,
  searchFilterChips,
  searchResults,
  won,
  type SearchResult,
} from '../data/mockData'
import { useStore } from '../data/store'
import TicketStub from '../features/market/TicketStub'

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
  const { tickets, wishlist, toggleWishlist } = useStore()
  const [params, setParams] = useSearchParams()
  const [chips, setChips] = useState(
    () => new Set(searchFilterChips.filter((c) => c.defaultOn).map((c) => c.id)),
  )
  // 원본 검색 화면은 챗봇이 넘긴 질의를 필드에 담은 채 열린다. 그 질의는 이미
  // 아래 칩으로 파싱돼 있으므로 문자열 매칭을 한 번 더 걸지 않는다 —
  // 사용자가 직접 입력했을 때(`?q=`)만 needle이 산다.
  const typed = params.get('q')
  const q = typed ?? searchCopy.defaultQuery

  const needle = (typed ?? '').trim().toLowerCase()
  const rows = searchResults
    .flatMap((result) => {
      const ticket = tickets.find((t) => t.id === result.ticketId)
      return ticket ? [{ result, ticket }] : []
    })
    .filter(({ result, ticket }) => {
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
          onChange={(e) =>
            // URL이 진실 원본. 비운 값도 `q=`로 남긴다 — 파라미터를 지우면
            // 기본 질의가 되살아나 사용자가 지운 글자가 되돌아온다.
            setParams({ q: e.target.value }, { replace: true })
          }
          placeholder={searchCopy.placeholder}
          aria-label="공연 검색"
          className="min-h-[44px] w-full bg-transparent text-base font-bold text-ink placeholder:font-normal placeholder:text-ink-secondary focus:outline-none"
        />
      </label>

      {/* 원본 `.filter-row` — 챗봇이 자연어를 바꿔놓은 조건 칩 (SRCH-BOT-009).
          줄바꿈하지 않고 화면 가장자리까지 흘러가는 가로 스크롤 한 줄이다. */}
      <div
        className="-mx-4 flex gap-2 overflow-x-auto px-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label="AI 변환 필터"
      >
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
              className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-pill border px-3.5 text-sm ${
                on
                  ? 'border-ink bg-ink font-bold text-surface'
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
        <ul className="flex flex-col gap-4">
          {rows.map(({ result, ticket }) => (
            <li key={result.id}>
              {/* 더치 매물은 자기 역경매 상세로, 그 밖은 공연 상세로 간다. */}
              <TicketStub
                to={
                  result.reverseListingId
                    ? `/reverse/listings/${result.reverseListingId}`
                    : `/tickets/${ticket.id}`
                }
                poster={ticket.poster}
                title={ticket.title}
                wished={wishlist.some((w) => w.ticketId === ticket.id)}
                onToggleWish={() => toggleWishlist(ticket.id)}
              >
                <h3 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                  {ticket.title}
                </h3>
                <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                  {ticket.dateLabel}
                  <span className="font-extrabold tabular-nums">{ticket.dday}</span>
                </p>
                <p className="mt-1 truncate text-[11px] font-semibold text-ink-secondary">
                  {result.castingLabel}
                </p>
                <p className="mt-1 text-[11px] font-semibold text-ink-secondary">
                  {result.seatLabel}
                  {result.adjacentGuaranteed && (
                    <span className="font-bold text-ink"> · 2매 연석 보증</span>
                  )}
                </p>
                <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                  <span className="text-[17px] font-black tracking-[-0.03em] text-ink tabular-nums">
                    {result.dutch ? `현재 ${won(result.price)}` : won(result.price)}
                  </span>
                  <span className="text-[11px] font-semibold text-ink-secondary tabular-nums">
                    정가 {won(ticket.listPrice)}
                  </span>
                  {/* 더치 매물은 할인율 대신 방식을 밝힌다 — 값이 계속 내려가기 때문이다. */}
                  <span className="text-[11px] font-extrabold text-green-deep tabular-nums">
                    {result.dutch
                      ? '더치옥션'
                      : `-${discountPct(ticket.listPrice, result.price)}%`}
                  </span>
                </div>
                <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {/* 원본 `.badge` / `.badge-auction`은 문구 앞에 `#shield` · `#clock` 글리프를 단다. */}
                  <span
                    className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[11px] font-extrabold ${
                      result.dutch
                        ? 'border-orange-soft bg-orange-soft text-ink'
                        : 'border-green-line bg-green-soft text-green-deep'
                    }`}
                  >
                    {result.dutch ? <ClockIcon className="size-3" /> : <ShieldIcon className="size-3" />}
                    {result.dutch ? '실시간 인하' : '안전결제'}
                  </span>
                  <span className="text-[11px] text-ink-secondary">
                    {result.noteLabel.replace('실시간 인하 · ', '')}
                  </span>
                </p>
              </TicketStub>
            </li>
          ))}
        </ul>
      )}

      {/* 원본 `.agent-shortcut` — 흰 카드다. 강조 초록 카드가 아니다. */}
      <section className="rounded-lg border border-line bg-surface p-4 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <strong className="text-sm font-extrabold text-ink">{searchCopy.emptyTitle}</strong>
            <p className="mt-1.5 text-[11px] leading-relaxed text-ink-secondary">
              {searchCopy.emptyBody}
            </p>
          </div>
          {/* 원본 `.tiny-g` — 한 곳이 트인 44px 링 + 초록 점. */}
          <span
            aria-hidden="true"
            className="relative size-11 shrink-0 rounded-pill border-[3.5px] border-ink border-r-transparent after:absolute after:right-[3px] after:bottom-[6px] after:size-2 after:rounded-pill after:bg-green after:shadow-[0_0_0_3px_var(--color-green-line)] after:content-['']"
          />
        </div>
        <Link
          to="/agents/new"
          className="mt-3.5 flex min-h-[48px] items-center justify-center rounded-md bg-ink text-sm font-extrabold text-surface shadow-[0_3px_10px_rgba(17,20,18,0.18)] transition-colors hover:bg-ink-secondary"
        >
          {searchCopy.emptyCta}
        </Link>
      </section>
    </div>
  )
}
