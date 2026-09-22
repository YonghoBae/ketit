import { useEffect, useMemo, useState } from 'react'
import { loadLastcall, type LastcallItem } from '../../api/lastcall'
import { ErrorState } from '../common/AsyncState'
import Button from '../common/Button'
import { performanceTitle } from './performanceTitle'
import { Skeleton } from '../common/Skeleton'
import PopularHero, { type PopularHeroItem } from './PopularHero'
import { ddayLabel } from './ddayLabel'

const dateLabel = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' })
const kstDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })

export default function ApiLastcallHero() {
  // 당일 공연의 임박 표시는 `HH:MM:SS` 카운트다운이라(`ddayLabel`) 초마다 다시 그려야
  // 숫자가 움직인다. 탭을 오래 열어 두면 타이머가 늦춰지므로 다시 보일 때도 맞춘다.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const update = () => setNow(Date.now())
    const onVisible = () => { if (document.visibilityState === 'visible') update() }
    const timer = window.setInterval(update, 1000)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  // 조회 기준일은 KST 달력 날짜다. 초마다 바뀌는 `now`에서 뽑아도 값은 자정에만 달라지므로
  // 아래 조회 효과가 1초마다 다시 돌지 않는다.
  const today = kstDate.format(new Date(now))

  const [rows, setRows] = useState<LastcallItem[] | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    // `to`를 주지 않는다(`PERF-LAST-003`). 오늘 공연이 없는 날 상한을 오늘로 주면 배너가
    // 영원히 빈다. limit 8은 공연 다섯 장을 채우기 위한 여유다 — 서버 행이 공연×회차라
    // 같은 공연의 다른 회차가 연달아 올 수 있다. 2026-09-22 실측 비율(9월 1.30, 10월
    // 1.02)로는 8행이면 덮는다. 못 채우면 적게 그린다 — 2차 요청을 보내지 않는다.
    loadLastcall({ from: today, limit: 8 }, controller.signal)
      .then((page) => { setRows(page.items); setError(null) })
      .catch((cause: Error) => { if (!controller.signal.aborted) setError(cause) })
    return () => controller.abort()
  }, [today, revision])

  // 공연 단위로 한 번만 줄인다. 서버가 이미 회차시각 오름차순으로 주므로 **한 공연의 첫
  // 등장이 그 공연의 가장 가까운 회차다** — 예전에 `Math.min`으로 최저가를 접고
  // `startsAt`을 비교한 것은 매물 검색 응답이 가격순이어서 필요했던 일이고, 그 정렬 때문에
  // 배너가 "제일 싼 100건" 안에서만 공연을 골라 오늘 공연을 통째로 놓쳤다.
  const items = useMemo(() => {
    if (!rows) return []
    const grouped = new Map<number, PopularHeroItem>()
    for (const row of rows) {
      if (grouped.has(row.performanceId)) continue
      grouped.set(row.performanceId, {
        id: row.performanceId,
        title: performanceTitle(row.title, row.venueName),
        venueName: row.venueName ?? '',
        posterUrl: row.posterUrl,
        periodLabel: dateLabel.format(new Date(row.sessionStartsAt)),
        ddayLabel: ddayLabel(row.sessionStartsAt, now),
        // `PopularHeroItem`의 필드명은 `lowestUnitPrice`지만 우리가 넣는 값은 NORMAL
        // 최저가다. 더치 현재가를 넣지 않는다(`PERF-LAST-006`) — 배너에 적히는 값이
        // 새로고침마다 바뀌면 안 된다. NORMAL이 없는 공연은 가격 줄이 비는 것이 맞다.
        lowestUnitPrice: row.lowestNormalPrice ?? undefined,
      })
    }
    return [...grouped.values()].slice(0, 5)
  }, [rows, now])

  // 나올 모양 그대로 자리를 잡는다 — 제목 한 줄과 포스터 카드 셋. 예전에는 bg-ink 520px
  // 검은 판이었는데, 그건 배너가 어두운 화면이던 시절의 것이라 지금은 로딩 중에만 검게
  // 번쩍이고 데이터가 오면 밝은 배너로 바뀌었다.
  if (rows === null && !error) return (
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

  // 조용히 빈 배너를 그리지 않는다 — 임박 공연이 없는 것과 못 불러온 것은 다른 일이고,
  // 배너는 홈 첫 구획이라 비어 있으면 서비스가 멈춘 것처럼 보인다.
  if (error) return <ErrorState error={error} title="임박 공연을 불러오지 못했어요." action={<Button onClick={() => setRevision((value) => value + 1)}>다시 시도</Button>} />
  return <PopularHero items={items} heading="임박 공연" itemLabel="임박 공연" moreTo="/lastcall" emptyText="지금 임박 공연이 없어요" />
}
