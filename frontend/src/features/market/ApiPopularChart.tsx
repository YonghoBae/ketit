import { performanceTitle } from './performanceTitle'
import { useEffect, useState } from 'react'
import { catalogApi, type PopularPerformances } from '../../api/catalog'
import { Skeleton } from '../common/Skeleton'
import PopularHero from './PopularHero'

/** 최근 로그인 회원의 조회 기록을 최대 5개 대형 배너로 표시한다. */
export default function ApiPopularChart() {
  const [data, setData] = useState<PopularPerformances | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    catalogApi.popularPerformances(5, controller.signal)
      .then(setData)
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [])

  if (failed) return <PopularHero items={[]} description="최근 조회 기록 기준" />

  if (!data) {
    return (
      <section className="grid min-h-[390px] content-end gap-3 rounded-lg bg-ink p-5 sm:min-h-[440px] sm:p-8">
        <p role="status" className="sr-only">많이 본 공연을 불러오는 중이에요.</p>
        <Skeleton className="h-6 w-40 bg-white/15" />
        <Skeleton className="h-10 w-3/4 bg-white/10" />
        <Skeleton className="h-5 w-1/2 bg-white/10" />
      </section>
    )
  }

  return <PopularHero description={`최근 ${data.windowHours}시간 조회 기준`} items={data.items.slice(0, 5).map((item) => ({ id: item.performanceId, title: performanceTitle(item.title, item.venueName), venueName: item.venueName, posterUrl: item.posterUrl, listingCount: item.listingCount, lowestUnitPrice: item.lowestUnitPrice }))} />
}
