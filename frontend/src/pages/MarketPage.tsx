import { useSearchParams } from 'react-router'
import { searchTickets } from '../data/mockData'
import { groupByPerformance } from '../data/performances'
import { useStore } from '../data/store'
import { EmptyNote } from '../features/my/ui'
import CategoryTabs from '../features/market/CategoryTabs'
import GenreChips from '../features/market/GenreChips'
import { usePerformanceGenres } from '../api/usePerformanceGenres'
import PerformanceCard from '../features/market/PerformanceCard'
import LastcallHero from '../features/market/LastcallHero'
import ApiLastcallHero from '../features/market/ApiLastcallHero'
import { usePerformanceBrowse } from '../api/usePerformanceBrowse'
import { USE_REAL_API } from '../config/runtime'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import HomeDutchSection from '../features/home-dutch/HomeDutchSection'
import { homeDutchPreview, previewDetailPath } from '../features/home-dutch/preview'
import { loadHomeDutch } from '../api/homeDutch'
import { periodLabel } from '../features/market/period'
import WishHeart from '../features/market/WishHeart'
import { useWishedIds } from '../features/market/wish'
import Button from '../features/common/Button'

/**
 * 마켓 목록의 단위는 매물이 아니라 공연이다(PERF-BROWSE-001).
 *
 * 같은 공연의 매물이 카드 열 장으로 늘어서면 목록이 읽히지 않는다. 공연 한 장으로 접고 실제
 * 매물은 공연 상세에서 연다 — 공연은 검색 필터가 아니라 진입점이라는 `SRCH-FLT-001`의 판단과
 * 같은 구조다. 조건을 걸어 매물을 직접 고르는 경로는 검색(`/search`)이 그대로 맡는다.
 */
export default function MarketPage() {
  const { tickets } = useStore()
  const [params, setParams] = useSearchParams()
  const category = params.get('category') ?? ''
  const api = usePerformanceBrowse(category, USE_REAL_API)
  // 카드마다 찜 여부를 묻지 않는다 — 내 찜 공연 식별자를 한 번 받아 겹쳐 그린다.
  const wish = useWishedIds()
  // 장르는 적재된 값에서 온다. 하드코딩한 `콘서트`·`뮤지컬`은 KOPIS에 없어서 두 탭이 언제나
  // 빈 목록이었다(PERF-BROWSE-003). 목업 미리보기는 목업 카테고리 체계를 그대로 쓴다.
  const genres = usePerformanceGenres(USE_REAL_API)
  const mockPerformances = groupByPerformance(
    searchTickets(tickets, '').filter((t) => !category || t.category === category),
  )
  const dutchPerformanceTitles = category && !(USE_REAL_API && api.loading)
    ? new Set((USE_REAL_API ? api.items : mockPerformances).map((item) => item.title))
    : undefined

  const next = (patch: Record<string, string>) => {
    const merged = { ...(category ? { category } : {}), ...patch }
    return Object.fromEntries(Object.entries(merged).filter(([, v]) => v))
  }

  return (
    <div className="h-full min-h-0 overflow-hidden">
      <h1 className="sr-only">마켓</h1>
      <div className="h-full snap-y snap-mandatory overflow-y-auto overscroll-y-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {!USE_REAL_API && <LastcallHero tickets={tickets} />}
        {USE_REAL_API && <ApiLastcallHero />}
        <section aria-label="거래 대시보드" className="h-full snap-start snap-always overflow-hidden">
          <div className="h-full overflow-y-auto overscroll-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="mx-auto w-full max-w-[1200px] px-4 pb-24 pt-6 md:px-6 md:pb-12 md:pt-8">
      <section id="listings-section" aria-labelledby="listings-heading" className="flex flex-col gap-4">
        <div>
          <h2 id="listings-heading" className="text-xl font-extrabold text-ink">지금 거래 가능한 공연</h2>
          <p className="mt-1 text-xs font-semibold text-brand-green">모든 매물이 정가 이하 · 중개 수수료 0원</p>
        </div>
        {USE_REAL_API ? (
          <GenreChips
            options={genres}
            selected={category ? [category] : []}
            // 마켓 홈은 한 장르만 본다 — 같은 칩을 다시 누르면 전체로 돌아간다.
            onToggle={(value) => setParams(next({ category: value === category ? '' : value }), { replace: true })}
          />
        ) : (
          <CategoryTabs
            value={category}
            onChange={(v) => setParams(next({ category: v }), { replace: true })}
          />
        )}
        {USE_REAL_API && api.loading ? (
          <LoadingState message="공연을 불러오는 중이에요." />
        ) : USE_REAL_API && api.error ? (
          <ErrorState error={api.error} title="공연을 불러오지 못했어요." action={<Button onClick={api.retry}>다시 시도</Button>} />
        ) : USE_REAL_API && api.items.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {api.items.map((item) => (
              // 하트가 제목을 가리지 않게 제목·공연장 줄에만 오른쪽 여백을 준다(모바일 가로 카드).
              <div key={item.id} className="relative [&_h3]:pr-10 [&_h3+p]:pr-10 sm:[&_h3]:pr-0 sm:[&_h3+p]:pr-0">
              <PerformanceCard
                to={`/performances/${item.id}`}
                item={{
                  id: item.id,
                  title: item.title,
                  genre: item.genre,
                  venueName: item.venueName,
                  posterUrl: item.posterUrl,
                  periodLabel: periodLabel(item.startsOn, item.endsOn),
                  availableListingCount: item.availableListingCount,
                  lowestNormalPrice: item.lowestNormalPrice,
                  dutchListingCount: item.dutchListingCount,
                }}
              />
              <WishHeart
                performanceId={item.id}
                title={item.title}
                signedIn={wish.signedIn}
                wished={wish.isWished(item.id)}
                onToggle={wish.toggle}
              />
              </div>
            ))}
          </div>
        ) : mockPerformances.length === 0 || USE_REAL_API ? (
          <EmptyNote
            hint="조건을 걸어두면 매물이 등록되는 즉시 알려드려요."
            action={{ label: '자동구매 걸기', to: '/agents/new' }}
          >
            조건에 맞는 공연이 없어요
          </EmptyNote>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {mockPerformances.map((performance) => (
              <PerformanceCard
                key={performance.id}
                to={`/performances/${performance.id}`}
                item={performance}
              />
            ))}
          </div>
        )}
      </section>
      <div className="border-t border-line pt-6 md:pt-8"><HomeDutchSection load={USE_REAL_API ? loadHomeDutch : homeDutchPreview} preview={!USE_REAL_API} performanceTitles={dutchPerformanceTitles} detailPath={USE_REAL_API ? undefined : previewDetailPath} /></div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
