import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { SlidersIcon } from '../AppShell/icons'
import type { SearchChip, SearchFilters } from '../api/catalog'
import { useFilterOptions } from '../api/useFilterOptions'
import { useListingSearch } from '../api/useListingSearch'
import { ErrorState } from '../features/common/AsyncState'
import { ListingListSkeleton } from '../features/common/Skeleton'
import ApiListingCard from '../features/market/ApiListingCard'
import SearchField from '../features/market/SearchField'
import { EmptyNote } from '../features/my/ui'
import FilterSheet from '../features/search/FilterSheet'
import GenreChips from '../features/market/GenreChips'
import { chipsOf, remove } from '../features/search/chat'
import { filtersFromParams, toSearchParams } from '../features/search/filterParams'
import SearchDiscovery from '../features/search/SearchDiscovery'
import { useRecentSearches } from '../features/search/useRecentSearches'
import Button from '../features/common/Button'
import PerformanceGroups from '../features/search/PerformanceGroups'
import { groupByPerformance } from '../features/search/groupByPerformance'

const PAGE = 40

/**
 * 결과 보기 방식. 기본은 공연별이고 `?view=listing`이면 매물을 한 장씩 늘어놓는다.
 * 검색 조건처럼 URL에 두지만 **검색 조건이 아니다** — `filtersFromParams`가 모르는 키라
 * API 요청에 실리지 않는다. 기본값이면 쿼리에서 뺀다.
 */
type ResultView = 'performance' | 'listing'
const viewOf = (params: URLSearchParams): ResultView => (params.get('view') === 'listing' ? 'listing' : 'performance')
/** `toSearchParams`는 검색 조건만 새로 쓴다. 보기 방식은 조건을 바꿔도 그대로 둔다. */
function keepView(next: URLSearchParams, current: URLSearchParams) {
  if (viewOf(current) === 'listing') next.set('view', 'listing')
  return next
}

/**
 * 머리글 건수. 모르면 `null`이고 머리글에서 숫자를 뺀다 — "0건"이라고 적고 카드를 보여 주면
 * 둘 중 하나는 거짓이다. 필터 옵션 응답의 `totalCount`가 정본이고, 그 조회가 실패했어도
 * 끝까지 받았다면 받은 개수가 곧 전체다.
 */
function countOf(totalCount: number | null, result: { loading: boolean; error: Error | null; hasMore: boolean; items: unknown[] }) {
  if (result.loading || result.error) return null
  if (totalCount !== null) return totalCount
  return result.hasMore ? null : result.items.length
}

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
 *
 * <p>로그인을 묻지 않는다. 검색과 필터 옵션은 공개 읽기다(`docs/api/search-api.md` §3) —
 * 홈 검색창을 누른 손님을 로그인 화면으로 돌려보내면 둘러볼 방법이 없다.
 */
export default function ApiSearchPage() {
  const [params, setParams] = useSearchParams()
  // 고른 조건은 URL에 둔다(MOBILE_UI.md). 상태에만 두면 결과를 눌렀다 뒤로 올 때 전부 풀린다.
  // 조건을 바꿀 때마다 히스토리를 쌓지 않는다 — 뒤로 가기가 조건 하나씩 되감는 버튼이 된다.
  const selected = useMemo(() => filtersFromParams(params), [params])
  const setSelected = (update: SearchFilters | ((current: SearchFilters) => SearchFilters)) =>
    setParams((current) => keepView(toSearchParams(
      current.get('q') ?? '',
      typeof update === 'function' ? update(filtersFromParams(current)) : update,
    ), current), { replace: true })
  // 검색어를 바꿔도 조건은 그대로 둔다. 조건이 상태에만 있던 때부터의 동작이다.
  const setQuery = (value: string) =>
    setParams((current) => keepView(toSearchParams(value, filtersFromParams(current)), current), { replace: true })
  const view = viewOf(params)
  const setView = (next: ResultView) =>
    setParams((current) => {
      const updated = new URLSearchParams(current)
      if (next === 'listing') updated.set('view', 'listing')
      else updated.delete('view')
      return updated
    }, { replace: true })
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetKey, setSheetKey] = useState(0)
  const q = params.get('q') ?? ''
  const searched = q.trim().length > 0
  const queryTooLong = q.trim().length > 200
  const recentSearches = useRecentSearches()

  const filters = useMemo<SearchFilters>(
    () => ({ ...selected, keyword: q.trim() || undefined }),
    [selected, q],
  )
  const { options } = useFilterOptions(filters, searched && !queryTooLong)
  const result = useListingSearch({ ...filters, limit: PAGE }, searched && !queryTooLong)

  // 걸린 조건을 칩으로 되돌린다. 화면에 보이지 않는 조건이 검색에 걸리지 않게 하려는 것이다.
  // 검색어와 장르는 칩으로 만들지 않는다 — 검색창과 장르 줄이 이미 그 상태를 보여주고
  // 끄게 해 준다. 같은 조건이 두 곳에 보이면 어느 쪽을 눌러야 하는지 알 수 없다.
  const chips = useMemo(
    () => chipsOf(selected).filter((chip) => chip.filter !== 'keyword' && chip.filter !== 'genres'),
    [selected],
  )

  const genres = options.genres
  const count = countOf(options.totalCount, result)
  const groups = useMemo(() => groupByPerformance(result.items), [result.items])
  const showGroups = view === 'performance' && !result.loading && !result.error && groups.length > 0

  const drop = (chip: SearchChip) => setSelected((current) => remove(current, chip))
  const search = (query: string) => {
    const normalized = query.trim()
    if (normalized) recentSearches.remember(normalized)
    setQuery(normalized)
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only">티켓 검색</h1>

      {/* 필터는 검색창 오른쪽 버튼이다(2026-09-28). 한 줄을 통째로 쓰던 `필터` 알약을
          옮겼다 — 고른 조건이 없으면 그 줄이 버튼 하나로 비어 있었다. 고른 조건 칩 줄은
          조건이 있을 때만 생긴다. 검색 전에는 거를 결과가 없으므로 버튼을 두지 않는다. */}
      {/* 버튼 높이는 검색창을 따라 늘인다(stretch) — 고정 크기를 주면 테두리 2px만큼 어긋난다. */}
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <SearchField
            label="티켓 검색"
            value={q}
            onChange={setQuery}
            onSubmit={search}
            placeholder="공연명으로 검색"
            maxLength={200}
            live={false}
            // 검색어가 있으면 결과를 보러 온 것이다 — 상세에서 돌아오거나 `?q=` 링크로 들어올 때
            // 키보드가 올라와 결과를 가리지 않게 한다.
            autoFocus={!q}
          />
        </div>
        {searched && (
          <button type="button" onClick={() => { setSheetKey((n) => n + 1); setSheetOpen(true) }}
            aria-label={chips.length > 0 ? `필터 ${chips.length}개 적용됨` : '필터'}
            className="relative grid w-12 shrink-0 place-items-center rounded-md border border-line bg-surface text-ink transition-colors duration-200 ease-out hover:bg-soft">
            <SlidersIcon />
            {chips.length > 0 && (
              <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand-green px-1 text-[11px] font-bold tabular-nums text-surface">
                {chips.length}
              </span>
            )}
          </button>
        )}
      </div>

      {/* 챗봇 진입점. 검색은 조건을 직접 고르는 화면이고 챗봇은 문장으로 묻는 화면이라
          별개다. 적어 둔 검색어가 있으면 들고 넘어간다.
          모바일에는 `FloatingButtons`이 같은 곳으로 가는 버튼을 띄우므로 md 이상에서만 보인다 —
          그쪽 FAB이 `md:hidden`이라 이걸 지우면 데스크톱에 챗봇 진입점이 없어진다. */}
      <Link
        to={`/search/chat${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`}
        className="hidden min-h-12 items-center justify-between gap-2 rounded-md border border-line bg-surface px-4 text-sm text-ink transition-colors duration-200 ease-out hover:bg-soft md:flex"
      >
        <span>찾는 걸 문장으로 물어보기</span>
        <span aria-hidden="true" className="text-xs font-bold text-ink-secondary">티켓 챗봇 ›</span>
      </Link>

      {queryTooLong && (
        <p role="alert" className="rounded-md border border-orange bg-orange-soft px-4 py-3 text-sm font-semibold text-ink">
          검색어는 200자 이하로 입력해주세요.
        </p>
      )}

      {!searched && (
        <SearchDiscovery
          recent={recentSearches.recent}
          onSearch={search}
          onRemove={recentSearches.remove}
          onClear={recentSearches.clear}
        />
      )}

      {searched && chips.length > 0 && <div className="flex flex-wrap items-center gap-2">
        {chips.map((chip, index) => (
          <button key={`${chip.filter}-${index}`} type="button" onClick={() => drop(chip)}
            aria-label={`${chip.label} 조건 빼기`}
            className="flex min-h-11 items-center gap-1.5 rounded-pill border border-green-line bg-green-soft px-3.5 text-sm font-bold text-brand-green transition-colors duration-200 ease-out hover:bg-surface">
            {chip.label}<span aria-hidden="true">×</span>
          </button>
        ))}
      </div>}

      {/* 장르는 시트 안이 아니라 본문에 둔다. 무엇을 볼지가 가장 먼저 정해지는 조건이고,
          KOPIS 장르 값은 하드코딩할 수 없다 — 적재된 값이 곧 목록이다(SRCH-FLT-010).
          칩은 마켓 홈과 같은 부품이다. */}
      {searched && <GenreChips
        options={genres.map((genre) => ({ value: String(genre.value), label: genre.label, count: genre.count }))}
        selected={(selected.genres ?? []).map(String)}
        onToggle={(value) => setSelected((current) => {
          const list = current.genres ?? []
          const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
          return { ...current, genres: next.length > 0 ? next : undefined }
        })}
      />}

      {searched && result.clearedSelections.length > 0 && (
        <p role="status" className="rounded-md border border-orange bg-orange-soft px-4 py-3 text-sm font-semibold text-ink">
          선택할 수 없어진 조건 {result.clearedSelections.length}개를 자동으로 해제하고 다시 검색했어요.
        </p>
      )}

      {searched && <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 className="text-base font-extrabold text-ink">
          {count !== null && <span className="tabular-nums">{count.toLocaleString('ko-KR')}건 </span>}
          <span className="text-xs font-semibold text-ink-secondary">{count !== null && '· '}낮은가격순</span>
          {/* 받은 매물로 센 공연 수다. 다음 페이지가 남았으면 공연도 더 있을 수 있다. */}
          {showGroups && <span className="text-xs font-semibold text-ink-secondary tabular-nums"> · 공연 {groups.length.toLocaleString('ko-KR')}개{result.hasMore ? ' 이상' : ''}</span>}
        </h2>
        <div role="group" aria-label="결과 보기" className="flex rounded-pill border border-line bg-surface p-0.5">
          {([['performance', '공연별'], ['listing', '매물별']] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)}
              className={`min-h-9 rounded-pill px-3.5 text-xs font-bold transition-colors duration-200 ease-out ${view === value ? 'bg-ink text-surface' : 'text-ink-secondary hover:text-ink'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>}

      {searched && (result.loading ? (
        <ListingListSkeleton count={4} />
      ) : result.error ? (
        <ErrorState error={result.error} title="검색 결과를 불러오지 못했어요." action={<Button onClick={result.retry}>다시 시도</Button>} />
      ) : result.items.length === 0 ? (
        <EmptyNote hint="조건을 줄이거나 자동구매로 등록해 보세요." action={{ label: '자동구매 등록하기', to: '/agents/new' }}>조건에 맞는 매물이 없어요</EmptyNote>
      ) : (
        <div className="flex flex-col gap-4">
          {view === 'performance'
            ? <PerformanceGroups groups={groups} hasMore={result.hasMore} />
            : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {result.items.map((item) => <ApiListingCard key={item.listingId} item={item} />)}
              </div>
            )}
          {/* 다음 페이지 오류는 목록 끝에서만 알린다. 이미 받은 카드를 오류 화면으로 바꿀 이유가 없다. */}
          {result.moreError
            ? <ErrorState error={result.moreError} title="다음 매물을 불러오지 못했어요."
                action={<Button variant="secondary" onClick={result.loadMore}>다시 시도</Button>} />
            : result.hasMore && (
              <Button variant="secondary" busy={result.loadingMore} onClick={result.loadMore} className="w-full sm:mx-auto sm:w-auto sm:min-w-40">
                {result.loadingMore && <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />}
                더 보기
              </Button>
            )}
        </div>
      ))}

      {/* 닫을 때 떼지 않는다. 떼면 Radix가 나가는 움직임을 줄 틈이 없어 즉시 사라진다.
          초안은 `key`로 초기화한다 — 열 때마다 숫자가 올라가 새 컴포넌트가 된다. */}
      {searched && <FilterSheet key={sheetKey} open={sheetOpen} onClose={() => setSheetOpen(false)}
        options={options} value={selected} keyword={q.trim() || undefined} onApply={setSelected} />
      }
    </div>
  )
}
