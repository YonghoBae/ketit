import { useEffect, useMemo, useRef, useState } from 'react'
import { performanceTitle } from '../features/market/performanceTitle'
import { Link, useSearchParams } from 'react-router'
import { useListingSearch } from '../api/useListingSearch'
import { USE_REAL_API } from '../config/runtime'
import { lastcallExtraTickets, won } from '../data/mockData'
import { useStore } from '../data/store'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import Button from '../features/common/Button'
import PosterImage from '../features/common/PosterImage'
import { EmptyNote } from '../features/my/ui'
import Carousel from '../features/common/Carousel'

type ViewMode = 'list' | 'calendar'
type LastcallItem = {
  id: string
  startsAt: Date
  title: string
  venue: string
  seat: string
  quantity: number
  price: number
  poster: string | null
  to: string
  /** 공연 상세 경로. 같은 회차 매물이 여럿일 때 카드가 여기로 보낸다. */
  performanceTo: string
}

/**
 * 같은 **공연의 같은 회차** 매물을 한 장으로 접은 것. 마켓 목록이 매물이 아니라 공연을
 * 단위로 삼는 것과 같은 이유다(`PERF-BROWSE-001`) — 같은 공연이 카드 열 장으로 늘어서면
 * 목록이 읽히지 않는다.
 *
 * 공연이 아니라 공연+회차로 묶는다. 임박 공연의 의미가 "이 회차가 곧 마감"이라, 공연으로만
 * 묶으면 서로 다른 회차가 한 장에 섞인다.
 */
type SessionGroup = {
  key: string
  title: string
  venue: string
  startsAt: Date
  poster: string | null
  /** 이 회차에 걸린 매물 수. 1이면 그 매물로, 2 이상이면 공연 상세로 보낸다. */
  count: number
  /** NORMAL·DUTCH를 가리지 않은 최저 단가. 카드가 "얼마부터"를 말한다. */
  lowestPrice: number
  to: string
  /** 매물이 하나뿐일 때만 좌석을 적는다. 여럿이면 좌석이 하나로 정해지지 않는다. */
  seat: string | null
  quantity: number | null
}

/**
 * 같은 시각끼리 묶어 시간순으로 세운다. `byDate`는 API가 준 순서 그대로인데 검색 기본
 * 정렬이 `ORDER BY unit_price ASC`라, 달력에서 고른 날이 가격순으로 나열됐다. 날짜를 눌러
 * 보는 맥락에서 알고 싶은 것은 "그날 몇 시에 무엇이"라 시간이 축이어야 한다.
 */
function groupByTime(items: LastcallItem[]): [string, LastcallItem[]][] {
  const groups = new Map<string, LastcallItem[]>()
  items
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .forEach((item) => {
      const at = timeLabel.format(item.startsAt)
      groups.set(at, [...(groups.get(at) ?? []), item])
    })
  return [...groups.entries()]
}

function groupBySession(items: LastcallItem[]): SessionGroup[] {
  const groups = new Map<string, SessionGroup>()
  items.forEach((item) => {
    const key = `${item.title}|${item.startsAt.getTime()}`
    const current = groups.get(key)
    groups.set(key, current
      ? {
          ...current,
          count: current.count + 1,
          lowestPrice: Math.min(current.lowestPrice, item.price),
          to: item.performanceTo,
          seat: null,
          quantity: null,
        }
      : {
          key, title: item.title, venue: item.venue, startsAt: item.startsAt, poster: item.poster,
          count: 1, lowestPrice: item.price, to: item.to, seat: item.seat, quantity: item.quantity,
        })
  })
  return [...groups.values()].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
}

type CalendarSummary = {
  key: string
  title: string
  startsAt: Date
  listingCount: number
}

const kstDateKey = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
})
const dayLabel = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', weekday: 'short',
})
const weekdayLabel = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', weekday: 'short' })
const timeLabel = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false,
})

function dateKey(date: Date) {
  return kstDateKey.format(date)
}

function monthRange(year: number, month: number) {
  const lastDay = new Date(year, month + 1, 0).getDate()
  return {
    from: `${year}-${String(month + 1).padStart(2, '0')}-01`,
    to: `${year}-${String(month + 1).padStart(2, '0')}-${lastDay}`,
  }
}

function seatLabel(item: { seatType: string; seatGrade: string; floor?: number | null; zone?: string | null; rowNo?: string | null }) {
  return item.seatType === 'STANDING'
    ? [item.seatGrade, item.zone].filter(Boolean).join(' ')
    : [item.seatGrade, item.floor ? `${item.floor}층` : '', item.zone, item.rowNo ? `${item.rowNo}열` : ''].filter(Boolean).join(' ')
}

/**
 * `임박 공연` 배지를 카드에 달지 않는다. 임박 공연 화면의 임박 공연 목록에서는 모든 카드에
 * 붙어 아무것도 구분하지 못하고, 쓰던 주황이 경고색(`--color-warning`과 같은 값)이라
 * 급하지 않은 카드까지 급해 보였다. 그 사실은 화면 제목이 이미 말한다.
 */
function priceLine(group: SessionGroup) {
  return <p>
    <strong className="text-lg font-extrabold text-ink">{won(group.lowestPrice)}</strong>
    <span className="ml-1 text-xs text-ink-secondary">{group.count > 1 ? '부터' : '1매 기준'}</span>
  </p>
}

/**
 * 달력 보기의 카드. 세로로 쌓고 버튼을 전체 폭으로 둔다.
 *
 * **한 구간에 몇 장이 있든 이 카드 하나만 쓴다.** 1건은 가로형, 여럿은 세로형으로 갈랐더니
 * 같은 화면 안에서 카드가 두 디자인으로 보였다. 컨테이너(캐러셀이냐 아니냐)만 다르고
 * 카드는 같아야 한다.
 */
function LastcallCardCompact({ group }: { group: SessionGroup }) {
  return <article className="grid h-full gap-3 rounded-md border border-line bg-surface p-3 shadow-sm">
    <div className="grid grid-cols-[56px_1fr] gap-3">
      <PosterImage src={group.poster} alt="" width={56} height={84} className="aspect-[2/3] w-full rounded-sm object-cover" />
      <div className="min-w-0">
        <h3 className="line-clamp-2 text-base font-bold text-ink [overflow-wrap:anywhere]">{performanceTitle(group.title, group.venue)}</h3>
        <p className="mt-1 truncate text-xs text-ink-secondary">{group.venue}</p>
      </div>
    </div>
    <p className="truncate text-xs text-ink-secondary">{group.count > 1 ? `매물 ${group.count}건` : `${group.seat} · ${group.quantity}매`}</p>
    <div className="mt-auto grid gap-2">
      {priceLine(group)}
      <Link to={group.to} className="inline-flex min-h-11 items-center justify-center rounded-md bg-ink px-4 text-sm font-bold text-surface">{group.count > 1 ? '매물 보기' : '티켓 보기'}</Link>
    </div>
  </article>
}

function LastcallCard({ group }: { group: SessionGroup }) {
  return <article className="grid grid-cols-[64px_1fr] gap-3 rounded-md border border-line bg-surface p-3 shadow-sm sm:grid-cols-[72px_1fr_auto] sm:items-center">
    <PosterImage src={group.poster} alt="" width={72} height={108} className="aspect-[2/3] h-full min-h-[96px] w-full rounded-sm object-cover" />
    <div className="min-w-0">
      <h3 className="text-base font-bold text-ink [overflow-wrap:anywhere] md:[overflow-wrap:normal]">{performanceTitle(group.title, group.venue)}</h3>
      <p className="mt-1 text-xs text-ink-secondary">{dayLabel.format(group.startsAt)} {timeLabel.format(group.startsAt)} · {group.venue}</p>
      <p className="mt-1 text-xs text-ink-secondary">{group.count > 1 ? `매물 ${group.count}건` : `${group.seat} · ${group.quantity}매`}</p>
    </div>
    <div className="col-span-2 flex items-center justify-between gap-3 border-t border-line-subtle pt-3 sm:col-span-1 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
      {priceLine(group)}
      <Link to={group.to} className="inline-flex min-h-11 items-center justify-center rounded-md bg-ink px-4 text-sm font-bold text-surface">{group.count > 1 ? '매물 보기' : '티켓 보기'}</Link>
    </div>
  </article>
}

/**
 * 한 시각 구간. **구간에 카드가 몇 장이든 같은 캐러셀, 같은 폭(`88%`)이다**(2026-09-21 결정).
 *
 * 한 장인 구간만 전체 폭으로 두었더니 한 화면에서 카드가 281px과 343px 두 크기로 섰다.
 * 임박 공연은 한 날짜의 구간을 위에서 아래로 훑는 화면이라, 구간마다 카드 크기가 달라지는
 * 것이 "이 줄은 넘길 수 있다"는 정보보다 먼저 눈에 걸렸다. 넘길 것이 없는 구간에서는
 * 화살표가 스스로 사라지므로(Embla `canScrollPrev/Next`) 감싸는 비용은 오른쪽 여백뿐이다.
 *
 * 구간 머리글의 건수는 매물 수 그대로다. 화면 제목의 `N건`과 같은 것을 세야 한다.
 */
function TimeSlot({ at, items }: { at: string; items: LastcallItem[] }) {
  const sessions = groupBySession(items)
  // 머리글과 캐러셀 사이에 간격을 두지 않는다. 캐러셀이 이미 `py-3`으로 12px을 들고 있어
  // `gap-3`을 더하면 24px이 되고, 구간 사이 간격도 24px이라 시각이 위아래 어느 쪽에도
  // 붙지 않고 떠 보였다. 지금은 자기 카드와 12px, 앞 구간과 32px이다.
  return <section aria-label={`${at} 시작`} className="grid min-w-0 gap-0">
    {/* 시간을 한 번만 적는다. 카드마다 반복하면 같은 시각이 열세 번 찍힌다. */}
    <div className="flex items-center gap-3">
      <time className="shrink-0 text-sm font-extrabold tabular-nums text-green-deep">{at}</time>
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
      <span className="shrink-0 text-xs text-ink-secondary">{sessions.length}개</span>
    </div>
    {/* 세로로 쌓지 않는다. 23:00 한 구간이 화면 열 개를 먹는다. 한 장뿐인 구간도 같은
        캐러셀에 넣어 카드 크기를 구간마다 흔들지 않는다. */}
    {/* 라벨과 머리글이 같은 것(공연 수)을 센다. `건`은 카드 안의 `매물 N건`에만 쓴다. */}
    <Carousel label={`${at} 시작 공연 ${sessions.length}개`}>
      {sessions.map((session) => <li key={session.key} className="w-[88%] shrink-0 sm:w-[46%]"><LastcallCardCompact group={session} /></li>)}
    </Carousel>
  </section>
}

function summarizePerformances(items: LastcallItem[]): CalendarSummary[] {
  const summaries = new Map<string, CalendarSummary>()
  items.forEach((item) => {
    const key = `${item.title}-${item.startsAt.getTime()}`
    const current = summaries.get(key)
    summaries.set(key, current ? { ...current, listingCount: current.listingCount + 1 } : {
      key, title: item.title, startsAt: item.startsAt, listingCount: 1,
    })
  })
  return [...summaries.values()].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
}

export default function LastcallPage({ embedded = false }: { embedded?: boolean }) {
  const now = new Date()
  const todayKey = dateKey(now)
  const [params, setParams] = useSearchParams()
  const requestedDate = params.get('date') ?? ''
  const parsedDate = new Date(`${requestedDate}T00:00:00+09:00`)
  const selectedDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) &&
    Number.isFinite(parsedDate.getTime()) && dateKey(parsedDate) === requestedDate ? requestedDate : dateKey(now)
  const year = Number(selectedDate.slice(0, 4))
  const month = Number(selectedDate.slice(5, 7)) - 1
  const view: ViewMode = !embedded && params.get('view') === 'calendar' ? 'calendar' : 'list'
  const updateQuery = (patch: Record<string, string>) => setParams(current => {
    const next = new URLSearchParams(current)
    Object.entries(patch).forEach(([key, value]) => next.set(key, value))
    return next
  })
  const setView = (value: ViewMode) => updateQuery({ view: value, date: selectedDate })
  const setSelectedDate = (date: string) => updateQuery({ date })
  const { tickets } = useStore()
  const range = monthRange(year, month)
  const api = useListingSearch({ dateFrom: range.from, dateTo: range.to, limit: 100 }, USE_REAL_API)

  const items = useMemo<LastcallItem[]>(() => {
    if (USE_REAL_API) {
      const monthFilterCleared = api.clearedSelections.some(({ filter }) => filter === 'dateFrom' || filter === 'dateTo')
      if (monthFilterCleared) return []
      return api.items.map((item) => ({
        id: String(item.listingId), startsAt: new Date(item.sessionStartsAt), title: item.performanceTitle,
        venue: item.venueName, seat: seatLabel(item), quantity: item.quantity, price: item.unitPrice,
        poster: item.performance.posterUrl, to: `/tickets/${item.listingId}`, performanceTo: `/performances/${item.performanceId}`,
      }))
    }
    return [...tickets, ...lastcallExtraTickets].flatMap((ticket) => {
      const match = ticket.dateLabel.match(/^(\d{1,2})\/(\d{1,2}).*?(\d{1,2}):(\d{2})/)
      if (!match) return []
      const startsAt = new Date(2026, Number(match[1]) - 1, Number(match[2]), Number(match[3]), Number(match[4]))
      if (startsAt.getFullYear() !== year || startsAt.getMonth() !== month) return []
      return [{ id: ticket.id, startsAt, title: ticket.title, venue: ticket.venue, seat: `${ticket.seatGrade} ${ticket.seatDetail}`, quantity: Number(ticket.quantityLabel.match(/\d+/)?.[0] ?? 1), price: ticket.price, poster: ticket.poster, to: `/tickets/${ticket.id}`, performanceTo: `/performances/${ticket.id}` }]
    })
  }, [api.clearedSelections, api.items, month, tickets, year])
  const byDate = useMemo(() => {
    const grouped = new Map<string, LastcallItem[]>()
    items.forEach((item) => grouped.set(dateKey(item.startsAt), [...(grouped.get(dateKey(item.startsAt)) ?? []), item]))
    return grouped
  }, [items])

  const firstDay = new Date(year, month, 1).getDay()
  const dayCount = new Date(year, month + 1, 0).getDate()
  const calendarCells = Array.from({ length: Math.ceil((firstDay + dayCount) / 7) * 7 }, (_, index) => index - firstDay + 1)
  // 시간순으로 묶는다. `byDate`는 API가 준 순서 그대로인데 검색 기본 정렬이
  // `ORDER BY unit_price ASC`라, 달력에서 고른 날이 가격순으로 나열됐다. 날짜를 눌러 보는
  // 맥락에서 알고 싶은 건 "그날 몇 시에 무엇이"라 시간이 축이어야 한다.
  // `useMemo`를 두지 않는다. 하루치 수십 건을 묶는 계산이라 비용이 없고, React Compiler가
  // 수동 메모이제이션을 보존하지 못해 오히려 이 컴포넌트 최적화를 통째로 건너뛴다.
  const selectedGroups = groupByTime([...(byDate.get(selectedDate) ?? [])])
  // 이 화면의 모든 숫자는 공연(회차) 수다. 카드 한 장이 곧 한 회차이므로 제목·구간 머리글·
  // 달력 칸이 전부 눈에 보이는 카드 수와 맞는다. 매물 수는 카드 안의 `매물 N건`이 맡는다 —
  // 예전에는 제목이 `3건`인데 카드가 두 장이라 어느 쪽이 맞는지 화면만 보고 알 수 없었다.
  const selectedCount = selectedGroups.reduce((total, [, group]) => total + groupBySession(group).length, 0)
  const [expanded, setExpanded] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)
  const orderedItems = useMemo(() => [...items].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()), [items])
  const visibleItems = embedded && !expanded ? orderedItems.slice(0, 2) : orderedItems
  const groupedList = useMemo(() => {
    const groups = new Map<string, LastcallItem[]>()
    visibleItems.forEach((item) => {
      const key = dateKey(item.startsAt)
      groups.set(key, [...(groups.get(key) ?? []), item])
    })
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
  }, [visibleItems])
  const focusRequested = embedded && params.get('lastcall') === '1'

  useEffect(() => {
    if (!focusRequested) return
    const timer = window.setTimeout(() => {
      sectionRef.current?.scrollIntoView({ block: 'start' })
      sectionRef.current?.focus({ preventScroll: true })
    })
    return () => window.clearTimeout(timer)
  }, [focusRequested])

  const changeMonth = (offset: number) => {
    const next = new Date(year, month + offset, 1)
    setExpanded(false)
    setSelectedDate(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`)
  }

  return <section ref={sectionRef} id="lastcall" tabIndex={-1} className="grid scroll-mt-24 gap-5 outline-none" aria-labelledby="lastcall-title">
    <div className="flex items-end justify-between gap-3"><div>{embedded ? <h2 id="lastcall-title" className="text-xl font-extrabold text-ink">임박 공연</h2> : <h1 id="lastcall-title" className="sr-only">공연일로 찾는 임박 공연</h1>}<p className="mt-2 text-sm text-ink-secondary">가까워진 공연을 마감 임박 순으로 확인하세요.</p></div>{embedded && <Link to="/lastcall?view=list" className="shrink-0 text-sm font-bold text-green-deep">전체 보기</Link>}</div>

    {!embedded && <div className="flex flex-col gap-3 rounded-md bg-surface p-3 sm:flex-row sm:items-center sm:justify-between">
      {/* 달력이 왼쪽이다. 이 화면의 기본 진입은 헤더 달력 아이콘이고, 날짜로 훑는 것이
          임박 공연의 주된 사용법이다 — 왼쪽이 먼저 읽힌다. 기본값은 여전히 `list`다. */}
      <div className="grid grid-cols-2 rounded-pill border border-line bg-surface p-1" role="group" aria-label="보기 방식">
        {(['calendar', 'list'] as const).map((mode) => <button key={mode} type="button" aria-pressed={view === mode} onClick={() => setView(mode)} className={`min-h-9 rounded-pill px-4 text-sm font-bold ${view === mode ? 'bg-ink text-surface' : 'text-ink-secondary'}`}>{mode === 'list' ? '리스트 보기' : '달력 보기'}</button>)}
      </div>
      <div className="grid grid-cols-[44px_1fr_44px] items-center" aria-label="조회 월">
        <button type="button" onClick={() => changeMonth(-1)} aria-label="이전 달" className="grid size-11 place-items-center rounded-full text-xl text-ink">‹</button>
        <strong className="min-w-[120px] text-center text-sm text-ink">{year}년 {month + 1}월</strong>
        <button type="button" onClick={() => changeMonth(1)} aria-label="다음 달" className="grid size-11 place-items-center rounded-full text-xl text-ink">›</button>
      </div>
    </div>}

    {USE_REAL_API && api.loading ? <LoadingState message="임박 공연을 불러오는 중이에요." /> : USE_REAL_API && api.error ? <ErrorState error={api.error} title="임박 공연을 불러오지 못했어요." action={<Button onClick={api.retry}>다시 시도</Button>} /> : view === 'list' ? (
      items.length ? <div className="grid gap-4">{groupedList.map(([key, dateItems]) => <section key={key} aria-labelledby={`lastcall-${key}`} className="grid gap-3"><div className="flex items-center gap-3"><h3 id={`lastcall-${key}`} className="shrink-0 text-sm font-extrabold text-ink">{dayLabel.format(dateItems[0].startsAt)}</h3><span className="h-px flex-1 bg-line" /><span className="text-xs font-bold text-orange-deep">공연 {groupBySession(dateItems).length}개</span></div>{groupBySession(dateItems).map((group) => <LastcallCard key={group.key} group={group} />)}</section>)}{embedded && items.length > 2 && <Button variant="secondary" onClick={() => setExpanded((value) => !value)}>{expanded ? '접기' : `${items.length - 2}개 더 보기`}</Button>}</div> : <EmptyNote hint="다른 달을 확인하거나 티켓 검색을 이용해 보세요." action={{ label: '티켓 검색', to: '/search' }}>이달에는 임박 공연이 없어요</EmptyNote>
    ) : <div className="grid gap-4">
      <div className="rounded-md border border-line bg-surface p-1 md:p-3">
        <div className="grid grid-cols-7 text-center text-xs font-bold text-ink-secondary">{'일월화수목금토'.split('').map((day) => <span key={day} className="py-2">{day}</span>)}</div>
        <div className="grid grid-cols-7 gap-0.5 md:gap-1">{calendarCells.map((day, index) => {
          if (day < 1 || day > dayCount) return <span key={`empty-${index}`} aria-hidden="true" className="min-h-12" />
          const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
          const dateItems = byDate.get(key) ?? []
          const summaries = summarizePerformances(dateItems)
          const count = summaries.length
          const selected = key === selectedDate
          const today = key === todayKey
          const summaryLabel = summaries.map((summary) => `${timeLabel.format(summary.startsAt)} ${summary.title}${summary.listingCount > 1 ? ` 매물 ${summary.listingCount}건` : ''}`).join(', ')
          // 칸에는 밀도만 싣는다. 제목은 아래 목록이 제대로 그리므로 여기서 9~11px로 두 번
          // 그릴 이유가 없다 — 모바일 칸 크기에서 제목 칩은 읽히지 않고 한글이 아무 데서나 끊겼다.
          //
          // 점이 아니라 숫자다. 점을 세는 방식은 3개까지만 정확하고 그 위는 `● ● ● 6`처럼
          // 규칙이 둘로 갈린다. 임박 공연에서 알고 싶은 건 "몇 개 남았나"라 숫자가 곧 답이다.
          return <button key={key} type="button" aria-pressed={selected} aria-current={today ? 'date' : undefined} aria-label={`${month + 1}월 ${day}일${today ? ', 오늘' : ''}${count ? `, 임박 공연 ${count}개, ${summaryLabel}` : ''}`} onClick={() => setSelectedDate(key)} className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-sm border py-2 ${selected ? 'border-brand-green bg-brand-green-soft' : 'border-transparent hover:bg-soft'}`}>
            <span className={`text-sm tabular-nums ${selected ? 'font-extrabold text-ink' : today ? 'font-extrabold text-brand-green-strong' : count ? 'font-semibold text-ink' : 'font-normal text-muted2'}`}>{day}</span>
            {/* 배지가 아니라 글자다. 원 안에 가두면 숫자가 장식처럼 보이고, 단위가 없으면
                무엇을 세는 숫자인지 화면만 보고는 알 수 없다. */}
            <span aria-hidden="true" className="flex h-4 items-center text-[11px] font-bold leading-none tabular-nums text-green-deep">
              {count > 0 && `${count}개`}
            </span>
          </button>
        })}</div>
        <p className="mt-3 text-center text-xs text-ink-secondary">공연 수가 표시된 날짜를 눌러 그날의 임박 공연을 확인하세요.</p>
      </div>
      {/* 날짜별 요약 상자를 두지 않는다. 바로 아래 카드 목록이 같은 `selectedItems`를 그리므로
          같은 17건을 시간+제목 목록과 카드로 두 번 보여주게 된다. 게다가 그 상자는 `md:hidden`
          이라 화면이 좁은 모바일에서만 중복이 생겼다. 건수는 목록 제목이 그대로 싣는다. */}
      <section aria-live="polite" aria-labelledby="selected-date-title" className="grid min-w-0 gap-3">
        {/* 날짜 머리글은 스크롤을 따라 붙는다. 구간을 내려가다 보면 지금 보는 날짜가 화면에서
            사라져 어느 날인지 알 수 없었다. 백바(52px) 바로 아래에 붙이고 배경을 페이지와 같은
            `bg-page`로 둔다 — 구분선이나 그림자를 그리면 붙지 않은 상태에서도 줄이 보여, 안 그래도
            선이 많은 화면에 가로줄이 하나 더 생긴다. 카드가 흰색이라 경계는 배경 차이로 충분하다. */}
        <h2 id="selected-date-title" className="sticky top-13 z-10 -mx-4 flex items-center justify-between gap-3 bg-page px-4 py-3">
          <span className="text-lg font-extrabold text-ink">{Number(selectedDate.slice(5, 7))}월 {Number(selectedDate.slice(8, 10))}일 ({weekdayLabel.format(new Date(`${selectedDate}T00:00:00+09:00`))})</span>
          {/* 달력에서 고른 칸과 같은 초록이다. `이 날짜를 보고 있다`가 위아래로 이어진다. */}
          <span className="shrink-0 rounded-pill bg-brand-green-soft px-3 py-1 text-xs font-bold text-green-deep">공연 {selectedCount}개</span>
        </h2>
        {/* 구간 사이는 20px, 머리글과 첫 구간은 12px이다 — 머리글이 자기 목록에 붙어야 한다. */}
        <div className="grid min-w-0 gap-5">
          {selectedCount ? selectedGroups.map(([at, group]) => <TimeSlot key={at} at={at} items={group} />)
            : <EmptyNote hint="공연 수가 표시된 다른 날짜를 선택해 보세요.">이 날짜에는 임박 공연이 없어요</EmptyNote>}
        </div>
      </section>
    </div>}
  </section>
}
