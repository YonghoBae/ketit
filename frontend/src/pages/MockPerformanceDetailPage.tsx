import { performanceTitle } from '../features/market/performanceTitle'
import { Link, Navigate, useParams } from 'react-router'
import { won } from '../data/mockData'
import { findMockPerformance } from '../data/performances'
import { useStore } from '../data/store'
import ApiListingCard from '../features/market/ApiListingCard'
import { mockListingItem } from '../features/market/mockListingItem'

/**
 * 목업 모드의 공연 상세. 실제 API 모드는 `PerformanceDetailPage`가 맡는다.
 *
 * 목업 티켓에는 공연 축이 없어 공연명으로 묶은 값을 쓴다(`data/performances.ts`). 화면 구조를
 * 확인하기 위한 프로토타입이며, 회차·좌석등급 정가처럼 서버에서만 오는 값은 여기 없다.
 */
export default function MockPerformanceDetailPage() {
  const { tickets } = useStore()
  const { performanceId } = useParams()
  const performance = performanceId ? findMockPerformance(tickets, performanceId) : null

  if (!performance) return <Navigate to="/" replace />

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">공연 상세</h1>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[320px_1fr]">
        <div className="relative -mx-4 grid h-[268px] place-items-center overflow-hidden bg-ink md:mx-0 md:h-auto md:self-start md:rounded-md">
          <div
            aria-hidden="true"
            className="absolute inset-0 scale-125 bg-cover bg-center opacity-45 blur-xl"
            style={{ backgroundImage: `url(${performance.posterUrl})` }}
          />
          <img
            src={performance.posterUrl ?? ''}
            alt={`${performance.title} 포스터`}
            width={320}
            height={480}
            className="relative aspect-[2/3] h-[236px] w-auto rounded-md object-cover shadow-md md:h-auto md:w-full"
          />
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <header>
            {performance.genre && <p className="text-xs font-bold text-brand-green">{performance.genre}</p>}
            <h2 className="mt-1 text-xl font-extrabold tracking-[-0.035em] text-ink">{performanceTitle(performance.title, performance.venueName)}</h2>
            <p className="mt-2 text-sm text-ink-secondary">{performance.venueName}</p>
            {performance.periodLabel && (
              <p className="mt-1 text-xs text-ink-secondary">{performance.periodLabel}</p>
            )}
          </header>

          <dl className="grid grid-cols-2 gap-2">
            <div className="rounded-md bg-soft p-3">
              <dt className="text-xs text-ink-secondary">판매 중인 매물</dt>
              <dd className="mt-0.5 text-sm font-bold text-ink">{performance.availableListingCount}건</dd>
            </div>
            <div className="rounded-md bg-soft p-3">
              <dt className="text-xs text-ink-secondary">최저가</dt>
              <dd className="mt-0.5 text-sm font-bold text-ink">
                {performance.lowestNormalPrice === null ? '가격 확인' : won(performance.lowestNormalPrice)}
              </dd>
            </div>
          </dl>

          <section aria-labelledby="mock-listings-title" className="flex flex-col gap-3">
            <h3 id="mock-listings-title" className="text-base font-extrabold text-ink">이 공연의 매물</h3>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              {performance.tickets.map((ticket) => (
                <ApiListingCard key={ticket.id} item={mockListingItem(ticket)} href={`/tickets/${ticket.id}`} />
              ))}
            </div>
          </section>

          <Link
            to="/agents/new"
            className="flex min-h-[52px] items-center justify-center rounded-md border border-line bg-surface px-4 text-sm font-bold text-ink"
          >
            이 공연 자동구매 설정
          </Link>
        </div>
      </div>
    </div>
  )
}
