import { useEffect, useMemo, useState } from 'react'
import type { ListingSearchItem } from '../../api/useListingSearch'
import { loadLastcallHero } from '../../api/lastcallHero'
import { ErrorState } from '../common/AsyncState'
import Button from '../common/Button'
import { performanceTitle } from './performanceTitle'
import { Skeleton } from '../common/Skeleton'
import PopularHero, { type PopularHeroItem } from './PopularHero'

const dateLabel = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' })
const kstDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })

/**
 * `D-2` 같은 임박 표시. 시각이 아니라 **KST 달력 날짜** 차이로 센다 — 23:30 공연과 00:30
 * 공연이 "몇 시간 뒤냐"로는 비슷하지만 사용자에게는 오늘과 내일로 갈리기 때문이다.
 */
function ddayLabel(sessionStartsAt: string, todayKst: string): string | undefined {
  const day = kstDate.format(new Date(sessionStartsAt))
  const diff = Math.round((Date.parse(`${day}T00:00:00+09:00`) - Date.parse(`${todayKst}T00:00:00+09:00`)) / 86400000)
  if (diff < 0) return undefined
  if (diff === 0) return '오늘'
  if (diff === 1) return '내일'
  return `D-${diff}`
}

export default function ApiLastcallHero() {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const [search, setSearch] = useState<{ items: ListingSearchItem[]; loading: boolean; error: Error | null }>({ items: [], loading: true, error: null })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setSearch({ items: [], loading: true, error: null })
    loadLastcallHero(controller.signal)
      .then((items) => { if (!controller.signal.aborted) setSearch({ items, loading: false, error: null }) })
      .catch((cause) => {
        if (!controller.signal.aborted) setSearch({ items: [], loading: false, error: cause instanceof Error ? cause : new Error('임박 공연을 불러오지 못했어요.') })
      })
    return () => controller.abort()
  }, [today, revision])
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
          ddayLabel: ddayLabel(item.sessionStartsAt, today),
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
          current.ddayLabel = ddayLabel(item.sessionStartsAt, today)
        }
      }
    })
    return [...grouped.values()].sort((a, b) => a.startsAt - b.startsAt).slice(0, 5)
  }, [search.items, today])

  // 나올 모양 그대로 자리를 잡는다 — 제목 한 줄과 포스터 카드 셋. 예전에는 bg-ink 520px
  // 검은 판이었는데, 그건 배너가 어두운 화면이던 시절의 것이라 지금은 로딩 중에만 검게
  // 번쩍이고 데이터가 오면 밝은 배너로 바뀌었다.
  if (search.loading) return (
    <section className="flex flex-col" aria-busy="true">
      <p role="status" className="sr-only">임박 공연을 불러오는 중이에요.</p>
      <Skeleton className="h-7 w-28 rounded-sm" />
      <div aria-hidden="true" className="mt-3 flex gap-4 overflow-hidden">
        {[0, 1, 2].map((index) => (
          <div key={index} className="w-[13rem] shrink-0">
            <Skeleton className="aspect-[2/3] w-full rounded-md" />
            <Skeleton className="mt-3 h-4 w-4/5 rounded-sm" />
            <Skeleton className="mt-2 h-3 w-3/5 rounded-sm" />
          </div>
        ))}
      </div>
    </section>
  )

  if (search.error) return <ErrorState error={search.error} title="임박 공연을 불러오지 못했어요." action={<Button onClick={() => setRevision((value) => value + 1)}>다시 시도</Button>} />
  return <PopularHero items={items} heading="임박 공연" itemLabel="임박 공연" emptyText="지금 임박 공연이 없어요" />
}
