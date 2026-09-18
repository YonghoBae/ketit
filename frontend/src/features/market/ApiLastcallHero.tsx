import { useMemo } from 'react'
import { useListingSearch } from '../../api/useListingSearch'
import { performanceTitle } from './performanceTitle'
import { Skeleton } from '../common/Skeleton'
import PopularHero, { type PopularHeroItem } from './PopularHero'

const dateLabel = new Intl.DateTimeFormat('ko-KR', { month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' })

export default function ApiLastcallHero() {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const search = useListingSearch({ dateFrom: today, limit: 100 })
  const items = useMemo(() => {
    const grouped = new Map<number, PopularHeroItem & { startsAt: number; listingCount: number }>()
    search.items.forEach((item) => {
      const start = Date.parse(item.sessionStartsAt)
      const current = grouped.get(item.performanceId)
      if (!current) {
        grouped.set(item.performanceId, {
          id: item.performanceId,
          title: performanceTitle(item.performanceTitle, item.venueName),
          venueName: item.venueName,
          posterUrl: item.performance.posterUrl,
          periodLabel: dateLabel.format(new Date(item.sessionStartsAt)),
          lowestUnitPrice: item.unitPrice,
          listingCount: 1,
          startsAt: start,
        })
      } else {
        current.listingCount += 1
        current.lowestUnitPrice = Math.min(current.lowestUnitPrice ?? item.unitPrice, item.unitPrice)
        if (start < current.startsAt) {
          current.startsAt = start
          current.periodLabel = dateLabel.format(new Date(item.sessionStartsAt))
        }
      }
    })
    return [...grouped.values()].sort((a, b) => a.startsAt - b.startsAt).slice(0, 5)
  }, [search.items])

  if (search.loading) return <section className="grid min-h-[520px] content-end gap-3 rounded-lg bg-ink p-5 sm:p-8"><p role="status" className="sr-only">라스트콜 공연을 불러오는 중이에요.</p><Skeleton className="h-6 w-40 bg-white/15" /><Skeleton className="h-10 w-3/4 bg-white/10" /></section>

  return <PopularHero items={search.error ? [] : items} heading="라스트콜 공연" eyebrow="LAST CALL" rankLabel="CLOSING SOON" itemLabel="라스트콜 공연" description="공연 임박 순" />
}
