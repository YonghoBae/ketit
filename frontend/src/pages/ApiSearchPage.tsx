import { useMemo, useState } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router'
import { type SearchChip, type SearchFilters } from '../api/catalog'
import { useListingSearch } from '../api/useListingSearch'
import { useNaturalLanguageSearch } from '../api/useNaturalLanguageSearch'
import { useAuth } from '../auth/AuthProvider'
import { searchCopy } from '../data/mockData'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import ApiListingCard from '../features/market/ApiListingCard'
import CategoryTabs from '../features/market/CategoryTabs'
import SearchField from '../features/market/SearchField'
import { EmptyNote } from '../features/my/ui'

function chipKey(query: string, index: number) {
  return `${query}:${index}`
}

function toSearchFilters(chips: SearchChip[], source: SearchFilters, disabled: Set<string>, query: string) {
  const filters: SearchFilters = { ...source, limit: 40 }
  const represented = [...new Set(chips.map((chip) => chip.filter))]
  const mutable = filters as Record<string, unknown>

  represented.forEach((filter) => {
    const enabled = chips.filter((chip, index) => chip.filter === filter && !disabled.has(chipKey(query, index)))
    const original = mutable[filter]
    if (enabled.length === 0) {
      delete mutable[filter]
    } else if (Array.isArray(original)) {
      mutable[filter] = enabled.flatMap((chip) => Array.isArray(chip.value) ? chip.value : [chip.value])
    } else {
      mutable[filter] = enabled.at(-1)?.value
    }
  })

  return filters
}

export default function ApiSearchPage() {
  const { token, loading: authLoading } = useAuth()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const [disabledChips, setDisabledChips] = useState<Set<string>>(() => new Set())
  const q = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const searched = q.trim().length > 0
  const queryTooLong = q.trim().length > 200
  const natural = useNaturalLanguageSearch(q, token, searched && !queryTooLong && Boolean(token))
  const response = natural.response
  const chips = useMemo(() => response?.interpretation.chips ?? [], [response])
  const relevantDisabled = chips.filter((_, index) => disabledChips.has(chipKey(q, index))).length
  const filters = useMemo(() => {
    if (!response) return { limit: 40 }
    const interpreted = response.interpretation.filters
    const source: SearchFilters = {
      dateFrom: interpreted.dateFrom ?? undefined,
      dateTo: interpreted.dateTo ?? undefined,
      time: interpreted.time ?? undefined,
      seatTypes: interpreted.seatTypes,
      seatGrades: interpreted.seatGrades,
      floors: interpreted.floors,
      zones: interpreted.zones,
      maxFrontNumber: interpreted.maxFrontNumber ?? undefined,
      quantity: interpreted.quantity ?? undefined,
      adjacentOnly: interpreted.adjacentOnly ?? undefined,
      keyword: interpreted.keyword ?? undefined,
      deliveryMethods: interpreted.deliveryMethods,
      sort: interpreted.sort ?? undefined,
    }
    return toSearchFilters(chips, source, disabledChips, q)
  }, [chips, disabledChips, q, response])
  const refined = useListingSearch(filters, Boolean(response && relevantDisabled > 0))
  const result = relevantDisabled > 0 ? refined : natural
  const rows = result.items.filter((item) => !category || item.performance.genre === category)
  const clearedSelections = relevantDisabled > 0
    ? refined.clearedSelections
    : response?.search.clearedSelections ?? []
  const pending = searched && !queryTooLong && (natural.loading || !response)

  const next = (patch: Record<string, string>) => {
    const merged = { ...(q ? { q } : {}), ...(category ? { category } : {}), ...patch }
    return Object.fromEntries(Object.entries(merged).filter(([, value]) => value))
  }

  if (authLoading) return <LoadingState message="로그인 정보를 확인하는 중이에요." />
  if (!token) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">검색 · AI 필터</h1>
      <SearchField
        value={q}
        onChange={(value) => setParams(next({ q: value }), { replace: true })}
        placeholder={searchCopy.placeholder}
        maxLength={200}
      />
      <CategoryTabs
        value={category}
        onChange={(value) => setParams(next({ category: value }), { replace: true })}
      />

      {!searched && (
        <div className="flex flex-col items-start gap-3 rounded-md bg-surface px-5 py-8 shadow-sm">
          <div>
            <p className="text-base font-bold text-ink">무엇을 찾으세요?</p>
            <p className="mt-1 text-xs text-ink-secondary">문장으로 적으면 조건으로 바꿔 드려요.</p>
          </div>
          <button type="button" onClick={() => setParams(next({ q: searchCopy.defaultQuery }), { replace: true })} className="min-h-[44px] rounded-pill border border-line bg-surface px-4 text-sm font-semibold text-ink">
            {searchCopy.defaultQuery}
          </button>
        </div>
      )}

      {queryTooLong && <p role="alert" className="rounded-md border border-orange bg-orange-soft px-4 py-3 text-sm font-semibold text-ink">검색어는 200자 이하로 입력해주세요.</p>}

      {response?.fallback && (
        <p role="status" className="rounded-md border border-orange-soft bg-orange-soft px-4 py-3 text-sm font-semibold text-ink">
          {response.fallback.notice}
        </p>
      )}

      {clearedSelections.length > 0 && <p role="status" className="rounded-md border border-orange bg-orange-soft px-4 py-3 text-sm font-semibold text-ink">선택할 수 없어진 조건 {clearedSelections.length}개를 자동으로 해제하고 다시 검색했어요.</p>}

      {chips.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-bold text-ink-secondary">이렇게 이해했어요 · 눌러서 조건을 끌 수 있어요</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="AI 변환 필터">
            {chips.map((chip, index) => {
              const key = chipKey(q, index)
              const on = !disabledChips.has(key)
              return (
                <button
                  key={`${chip.filter}-${chip.label}-${index}`}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setDisabledChips((current) => {
                    const nextChips = new Set(current)
                    if (on) nextChips.add(key)
                    else nextChips.delete(key)
                    return nextChips
                  })}
                  className={`min-h-[44px] rounded-pill border px-3.5 text-sm ${on ? 'border-green-deep bg-green-soft font-bold text-green-deep' : 'border-line bg-surface font-semibold text-ink-secondary'}`}
                >
                  {chip.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {(response?.unsupportedExpressions.length || response?.unresolvedValues.length) ? (
        <div className="rounded-md border border-line bg-surface px-4 py-3 text-xs text-ink-secondary">
          {response.unsupportedExpressions.map((issue, index) => <p key={`unsupported-${index}`}>적용하지 못한 표현: {issue.expression ?? issue.value} ({issue.reason})</p>)}
          {response.unresolvedValues.map((issue, index) => <p key={`unresolved-${index}`}>찾지 못한 조건: {issue.value} ({issue.reason})</p>)}
        </div>
      ) : null}

      {searched && !queryTooLong && <h2 className="text-base font-extrabold text-ink">검색 결과 {rows.length}건</h2>}
      {pending || (searched && result.loading) ? (
        <LoadingState message="검색 조건을 분석하고 있어요." />
      ) : searched && !queryTooLong && result.error ? (
        <ErrorState error={result.error} title="검색 결과를 불러오지 못했어요." />
      ) : searched && !queryTooLong && rows.length === 0 ? (
        <EmptyNote hint="조건을 줄이거나 예약구매로 등록해 보세요.">{`'${q}' 검색 결과가 없어요`}</EmptyNote>
      ) : searched && !queryTooLong ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {rows.map((item) => <ApiListingCard key={item.listingId} item={item} />)}
        </div>
      ) : null}

      <section className="flex flex-col gap-3 rounded-md border border-green-line bg-green-soft p-4">
        <div>
          <strong className="text-sm font-bold text-ink">{searchCopy.emptyTitle}</strong>
          <p className="mt-1 text-xs leading-relaxed text-ink">{searchCopy.emptyBody}</p>
        </div>
        <Link to="/agents/new" className="flex min-h-[48px] items-center justify-center rounded-md bg-ink text-sm font-bold text-surface transition-opacity hover:opacity-90">
          {searchCopy.emptyCta}
        </Link>
      </section>
    </div>
  )
}
