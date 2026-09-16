import { useMemo, useState } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router'
import type { SearchChip, SearchFilters } from '../api/catalog'
import { useFilterOptions } from '../api/useFilterOptions'
import { useListingSearch } from '../api/useListingSearch'
import { useAuth } from '../auth/AuthProvider'
import { searchCopy } from '../data/mockData'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import { ListingListSkeleton } from '../features/common/Skeleton'
import ApiListingCard from '../features/market/ApiListingCard'
import SearchField from '../features/market/SearchField'
import { EmptyNote } from '../features/my/ui'
import FilterSheet from '../features/search/FilterSheet'
import { chipsOf, remove } from '../features/search/chat'

const PAGE = 40

/**
 * 검색. 구매자가 조건을 **직접** 고르는 화면이다.
 *
 * <p>문장을 해석하는 일은 챗봇(`/search/chat`)이 한다. 이 화면은 그 호출을 하지 않는다 —
 * 두 화면이 같은 일을 하면 어느 쪽을 고쳐야 하는지 알 수 없고, 사용자도 무엇이 다른지
 * 알 수 없다. 여기서 만든 조건과 챗봇이 만든 조건은 같은 검색 API로 들어간다.
 *
 * <p>필터 항목은 `SRCH-FLT-001`의 열 개 닫힌 집합이고 정렬은 낮은가격순 하나뿐이므로
 * (`SRCH-FLT-002`) 화면의 무게는 전부 필터에 있다. 값마다 건수를 보여주는 것이 그 무게를
 * 감당하는 방법이다 — 누르기 전에 결과를 알 수 있다.
 */
export default function ApiSearchPage() {
  const { token, loading: authLoading } = useAuth()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const [selected, setSelected] = useState<SearchFilters>({})
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetKey, setSheetKey] = useState(0)
  const q = params.get('q') ?? ''
  const queryTooLong = q.trim().length > 200

  const filters = useMemo<SearchFilters>(
    () => ({ ...selected, keyword: q.trim() || undefined }),
    [selected, q],
  )
  const { options } = useFilterOptions(filters, Boolean(token) && !queryTooLong)
  const result = useListingSearch({ ...filters, limit: PAGE }, Boolean(token) && !queryTooLong)

  // 걸린 조건을 칩으로 되돌린다. 화면에 보이지 않는 조건이 검색에 걸리지 않게 하려는 것이다.
  // 검색어와 장르는 칩으로 만들지 않는다 — 검색창과 장르 줄이 이미 그 상태를 보여주고
  // 끄게 해 준다. 같은 조건이 두 곳에 보이면 어느 쪽을 눌러야 하는지 알 수 없다.
  const chips = useMemo(
    () => chipsOf(selected).filter((chip) => chip.filter !== 'keyword' && chip.filter !== 'genres'),
    [selected],
  )

  // 고른 것을 앞에, 나머지는 건수 많은 순으로. 이름순이면 가장 많은 장르가 오른쪽으로
  // 밀려 안 보이고, 고른 장르가 화면 밖으로 나가면 끌 방법이 사라진다.
  const genres = useMemo(() => {
    const picked = selected.genres ?? []
    return [...options.genres].sort((a, b) => {
      const on = Number(picked.includes(String(b.value))) - Number(picked.includes(String(a.value)))
      return on !== 0 ? on : b.count - a.count
    })
  }, [options.genres, selected.genres])

  if (authLoading) return <LoadingState message="로그인 정보를 확인하는 중이에요." />
  if (!token) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }

  const drop = (chip: SearchChip) => setSelected((current) => remove(current, chip))

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">티켓 검색</h1>

      <SearchField
        value={q}
        onChange={(value) => setParams(value ? { q: value } : {}, { replace: true })}
        placeholder="공연명으로 검색"
        maxLength={200}
      />

      {/* 챗봇 진입점. 검색은 조건을 직접 고르는 화면이고 챗봇은 문장으로 묻는 화면이라
          별개다. 적어 둔 검색어가 있으면 들고 넘어간다. */}
      <Link
        to={`/search/chat${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`}
        className="flex min-h-12 items-center justify-between gap-2 rounded-md border border-line bg-surface px-4 text-sm text-ink transition-colors duration-200 ease-out hover:bg-soft"
      >
        <span>찾는 걸 문장으로 물어보기</span>
        <span aria-hidden="true" className="text-xs font-bold text-ink-secondary">티켓 챗봇 ›</span>
      </Link>

      {queryTooLong && (
        <p role="alert" className="rounded-md border border-orange bg-orange-soft px-4 py-3 text-sm font-semibold text-ink">
          검색어는 200자 이하로 입력해주세요.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => { setSheetKey((n) => n + 1); setSheetOpen(true) }}
          className="flex min-h-11 items-center gap-1.5 rounded-pill border border-ink bg-surface px-4 text-sm font-bold text-ink transition-colors duration-200 ease-out hover:bg-soft">
          필터
          {chips.length > 0 && <span className="tabular-nums text-green-deep">{chips.length}</span>}
        </button>
        {chips.map((chip, index) => (
          <button key={`${chip.filter}-${index}`} type="button" onClick={() => drop(chip)}
            aria-label={`${chip.label} 조건 빼기`}
            className="flex min-h-11 items-center gap-1.5 rounded-pill border border-green-line bg-green-soft px-3.5 text-sm font-bold text-green-deep transition-colors duration-200 ease-out hover:bg-surface">
            {chip.label}<span aria-hidden="true">×</span>
          </button>
        ))}
      </div>

      {/* 장르는 시트 안이 아니라 본문에 둔다. 무엇을 볼지가 가장 먼저 정해지는 조건이고,
          KOPIS 장르 값은 하드코딩할 수 없다 — 적재된 값이 곧 목록이다(SRCH-FLT-010). */}
      {genres.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="group" aria-label="장르">
          {genres.map((genre) => {
            const on = (selected.genres ?? []).includes(String(genre.value))
            return (
              <button key={genre.value} type="button" aria-pressed={on}
                onClick={() => setSelected((current) => {
                  const list = current.genres ?? []
                  const next = on ? list.filter((v) => v !== genre.value) : [...list, String(genre.value)]
                  return { ...current, genres: next.length > 0 ? next : undefined }
                })}
                className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-pill border px-4 text-sm transition-colors duration-200 ease-out ${
                  on ? 'border-green-deep bg-green-soft font-bold text-green-deep' : 'border-line bg-surface text-ink hover:bg-soft'}`}>
                {genre.label}
                <span className={`text-xs tabular-nums ${on ? 'text-green-deep' : 'text-ink-secondary'}`}>{genre.count}</span>
              </button>
            )
          })}
        </div>
      )}

      {result.clearedSelections.length > 0 && (
        <p role="status" className="rounded-md border border-orange bg-orange-soft px-4 py-3 text-sm font-semibold text-ink">
          선택할 수 없어진 조건 {result.clearedSelections.length}개를 자동으로 해제하고 다시 검색했어요.
        </p>
      )}

      <h2 className="text-base font-extrabold text-ink">
        {options.totalCount}건 <span className="text-xs font-semibold text-ink-secondary">· 낮은가격순</span>
      </h2>

      {result.loading ? (
        <ListingListSkeleton count={4} />
      ) : result.error ? (
        <ErrorState error={result.error} title="검색 결과를 불러오지 못했어요." />
      ) : result.items.length === 0 ? (
        <EmptyNote hint="조건을 줄이거나 예약구매로 등록해 보세요.">조건에 맞는 매물이 없어요</EmptyNote>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {result.items.map((item) => <ApiListingCard key={item.listingId} item={item} />)}
        </div>
      )}

      <section className="flex flex-col gap-3 rounded-md border border-green-line bg-green-soft p-4">
        <div>
          <strong className="text-sm font-bold text-ink">{searchCopy.emptyTitle}</strong>
          <p className="mt-1 text-xs leading-relaxed text-ink">{searchCopy.emptyBody}</p>
        </div>
        <Link to="/agents/new" className="flex min-h-12 items-center justify-center rounded-md bg-ink text-sm font-bold text-surface transition-opacity hover:opacity-90">
          {searchCopy.emptyCta}
        </Link>
      </section>

      {/* 닫을 때 떼지 않는다. 떼면 Radix가 나가는 움직임을 줄 틈이 없어 즉시 사라진다.
          초안은 `key`로 초기화한다 — 열 때마다 숫자가 올라가 새 컴포넌트가 된다. */}
      <FilterSheet key={sheetKey} open={sheetOpen} onClose={() => setSheetOpen(false)}
        options={options} value={selected} onApply={setSelected} />
    </div>
  )
}
