import { useEffect, useMemo, useState } from 'react'
import { loadLastcall, type LastcallItem } from '../../api/lastcall'
import { ErrorState } from '../common/AsyncState'
import Button from '../common/Button'
import { performanceTitle } from './performanceTitle'
import { Skeleton } from '../common/Skeleton'
import PopularHero, { type PopularHeroItem } from './PopularHero'
import { ddayLabel, isCountdownSession } from './ddayLabel'
import CountdownLabel from './CountdownLabel'
import { preloadPoster } from '../common/posterImageUrl'
import { formatSeoul } from '../common/datetime'

const dateLabel = (value: string) => formatSeoul(value, { month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' })
const kstDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })

const HERO_CARD_COUNT = 10
const HERO_FETCH_LIMIT = 16
const REFETCH_AFTER_START_MS = 90_000
const MAX_TIMEOUT_MS = 2_147_483_647
const CLOCK_TICK_MS = 60_000

export default function ApiLastcallHero() {
  // 배너 전체의 시계는 1분 간격이다. 초 단위로 움직이는 것은 당일 회차의 `HH:MM:SS`
  // 글자뿐이라 그건 `CountdownLabel`이 혼자 다시 그린다 — 예전에는 여기서 1초마다
  // `now`를 바꿔 카드 30장(열 장 × 세 벌)을 매초 다시 그렸고, 오늘 공연이 없어 카운트다운이
  // 하나도 없는 날에도 그랬다. 1분 틱은 `내일`→카운트다운 같은 날짜 경계와 자정의 재조회를
  // 맡는다. 탭을 오래 열어 두면 타이머가 늦춰지므로 다시 보일 때도 맞춘다.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const update = () => setNow(Date.now())
    const onVisible = () => { if (document.visibilityState === 'visible') update() }
    const timer = window.setInterval(update, CLOCK_TICK_MS)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  // 조회 기준일은 KST 달력 날짜다. 분마다 바뀌는 `now`에서 뽑아도 값은 자정에만 달라지므로
  // 아래 조회 효과가 1분마다 다시 돌지 않는다.
  const today = kstDate.format(new Date(now))

  const [rows, setRows] = useState<LastcallItem[] | null>(null)
  const [rowsFetchedAt, setRowsFetchedAt] = useState<number | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    // `to`를 주지 않는다(`PERF-LAST-003`). 오늘 공연이 없는 날 상한을 오늘로 주면 배너가
    // 영원히 빈다. limit 16은 공연 열 장을 채우기 위한 여유다 — 서버 행이 공연×회차라
    // 같은 공연의 다른 회차가 연달아 올 수 있다. 2026-09-22 실측 비율(9월 1.30, 10월
    // 1.02)로는 13행이면 덮고, 남는 세 행은 이미 시작해 화면에서 빼는 회차 몫이다.
    // 못 채우면 적게 그린다 — 장수를 채우려고 2차 요청을 보내지 않는다.
    loadLastcall({ from: today, limit: HERO_FETCH_LIMIT }, controller.signal)
      .then((page) => {
        const current = Date.now()
        preloadPoster(page.items.find((row) => Date.parse(row.sessionStartsAt) > current)?.posterUrl)
        setRows(page.items)
        setRowsFetchedAt(current)
        setError(null)
      })
      .catch((cause: Error) => { if (!controller.signal.aborted) setError(cause) })
    return () => controller.abort()
  }, [today, revision])

  // 가장 이른 회차가 시작하면 그 카드는 아래 `items`에서 바로 빠진다. 빈자리는 서버에서
  // 다시 받아 채우는데, 서버가 지난 회차의 매물을 내리는 것은 1분 틱이라(`LIST-STATE-008`)
  // 시작 직후에 부르면 같은 회차가 또 온다. 그래서 틱 한 번과 여유를 더 기다린다.
  // 다시 받은 응답에 지난 회차가 남아 있어도 다음 예약은 아직 시작하지 않은 회차만 보므로
  // 같은 회차로 요청이 되풀이되지 않는다.
  const nextStart = useMemo(() => {
    if (!rows || rowsFetchedAt === null) return null
    // 응답을 받은 순간을 기준으로 예약한다. 초 단위 now를 쓰면 회차 시작 순간 upcoming에서
    // 빠지며 이미 잡아 둔 재조회 타이머까지 취소된다.
    const upcoming = rows.map((row) => Date.parse(row.sessionStartsAt)).filter((startsAt) => startsAt > rowsFetchedAt)
    return upcoming.length ? Math.min(...upcoming) : null
  }, [rows, rowsFetchedAt])
  useEffect(() => {
    if (nextStart === null) return
    // setTimeout은 2^31-1ms(약 24.8일)를 넘기면 곧바로 불린다. 그보다 먼 회차는 날짜가
    // 바뀔 때의 재조회가 먼저 온다.
    const delay = Math.min(nextStart - Date.now() + REFETCH_AFTER_START_MS, MAX_TIMEOUT_MS)
    const timer = window.setTimeout(() => setRevision((value) => value + 1), delay)
    return () => window.clearTimeout(timer)
  }, [nextStart])

  // 시계가 1분 간격이라 회차 시작 순간에는 따로 깨어난다 — 그래야 시작한 카드가 최대
  // 1분 동안 `00:00:00`도 없이 남지 않고 곧바로 빠진다. 위의 재조회 예약과 달리 `now`
  // 기준이라 카드가 빠질 때마다 다음 회차로 다시 잡힌다.
  const nextRemoval = useMemo(() => {
    if (!rows) return null
    const upcoming = rows.map((row) => Date.parse(row.sessionStartsAt)).filter((startsAt) => startsAt > now)
    return upcoming.length ? Math.min(...upcoming) : null
  }, [rows, now])
  useEffect(() => {
    if (nextRemoval === null) return
    const delay = Math.min(Math.max(nextRemoval - Date.now(), 0) + 1, MAX_TIMEOUT_MS)
    const timer = window.setTimeout(() => setNow(Date.now()), delay)
    return () => window.clearTimeout(timer)
  }, [nextRemoval])

  // 공연 단위로 한 번만 줄인다. 서버가 이미 회차시각 오름차순으로 주므로 **한 공연의 첫
  // 등장이 그 공연의 가장 가까운 회차다** — 예전에 `Math.min`으로 최저가를 접고
  // `startsAt`을 비교한 것은 매물 검색 응답이 가격순이어서 필요했던 일이고, 그 정렬 때문에
  // 배너가 "제일 싼 100건" 안에서만 공연을 골라 오늘 공연을 통째로 놓쳤다.
  const items = useMemo(() => {
    if (!rows) return []
    const grouped = new Map<number, PopularHeroItem>()
    for (const row of rows) {
      // 시작한 회차는 더 살 수 없다. 서버 틱이 매물을 내리기 전이라도 화면에서 먼저 뺀다 —
      // 그러면 같은 공연의 다음 회차가 그 공연의 카드가 된다.
      if (Date.parse(row.sessionStartsAt) <= now) continue
      if (grouped.has(row.performanceId)) continue
      grouped.set(row.performanceId, {
        id: row.performanceId,
        title: performanceTitle(row.title, row.venueName),
        venueName: row.venueName ?? '',
        posterUrl: row.posterUrl,
        periodLabel: dateLabel(row.sessionStartsAt),
        ddayLabel: isCountdownSession(row.sessionStartsAt, now)
          ? <CountdownLabel startsAt={row.sessionStartsAt} />
          : ddayLabel(row.sessionStartsAt, now),
        // 더치 현재가를 포함한 최저가다(`PERF-LAST-006`). 같은 공연의 가장 이른 회차 값이다.
        lowestUnitPrice: row.lowestUnitPrice ?? undefined,
      })
    }
    return [...grouped.values()].slice(0, HERO_CARD_COUNT)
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
  // 배너는 홈 첫 구획이라 비어 있으면 서비스가 멈춘 것처럼 보인다. 이미 그린 배너가 있으면
  // 회차 경과 뒤의 재조회가 실패해도 오류로 덮지 않는다 — 지난 카드는 위에서 이미 빠졌다.
  if (error && rows === null) return <ErrorState error={error} title="임박 공연을 불러오지 못했어요." action={<Button onClick={() => setRevision((value) => value + 1)}>다시 시도</Button>} />
  return <PopularHero items={items} heading="임박 공연" itemLabel="임박 공연" moreTo="/lastcall" emptyText="지금 임박 공연이 없어요" />
}
