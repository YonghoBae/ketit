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

function LastcallCard({ item }: { item: LastcallItem }) {
  return <article className="grid grid-cols-[64px_1fr] gap-3 rounded-md border border-line bg-surface p-3 shadow-sm sm:grid-cols-[72px_1fr_auto] sm:items-center">
    <PosterImage src={item.poster} alt="" width={72} height={108} className="aspect-[2/3] h-full min-h-[96px] w-full rounded-sm object-cover" />
    <div className="min-w-0">
      <span className="inline-flex rounded-sm border border-orange bg-orange-soft px-2 py-0.5 text-xs font-bold text-ink">라스트콜</span>
      <h3 className="mt-1 text-base font-bold text-ink [overflow-wrap:anywhere] md:[overflow-wrap:normal]">{performanceTitle(item.title, item.venue)}</h3>
      <p className="mt-1 text-xs text-ink-secondary">{dayLabel.format(item.startsAt)} {timeLabel.format(item.startsAt)} · {item.venue}</p>
      <p className="mt-1 text-xs text-ink-secondary">{item.seat} · {item.quantity}매</p>
    </div>
    <div className="col-span-2 flex items-center justify-between gap-3 border-t border-line-subtle pt-3 sm:col-span-1 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
      <p className="text-right"><strong className="text-lg font-extrabold text-ink">{won(item.price)}</strong><span className="block text-xs text-ink-secondary">1매 기준</span></p>
      <Link to={item.to} className="inline-flex min-h-11 items-center justify-center rounded-md bg-ink px-4 text-sm font-bold text-surface">티켓 보기</Link>
    </div>
  </article>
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
        poster: item.performance.posterUrl, to: `/tickets/${item.listingId}`,
      }))
    }
    return [...tickets, ...lastcallExtraTickets].flatMap((ticket) => {
      const match = ticket.dateLabel.match(/^(\d{1,2})\/(\d{1,2}).*?(\d{1,2}):(\d{2})/)
      if (!match) return []
      const startsAt = new Date(2026, Number(match[1]) - 1, Number(match[2]), Number(match[3]), Number(match[4]))
      if (startsAt.getFullYear() !== year || startsAt.getMonth() !== month) return []
      return [{ id: ticket.id, startsAt, title: ticket.title, venue: ticket.venue, seat: `${ticket.seatGrade} ${ticket.seatDetail}`, quantity: Number(ticket.quantityLabel.match(/\d+/)?.[0] ?? 1), price: ticket.price, poster: ticket.poster, to: `/tickets/${ticket.id}` }]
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
  const selectedItems = byDate.get(selectedDate) ?? []
  const selectedSummaries = summarizePerformances(selectedItems)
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
    <div className="flex items-end justify-between gap-3"><div>{embedded ? <h2 id="lastcall-title" className="text-xl font-extrabold text-ink">라스트콜</h2> : <h1 id="lastcall-title" className="text-2xl font-extrabold text-ink">공연일로 찾는 라스트콜</h1>}<p className="mt-2 text-sm text-ink-secondary">가까워진 공연을 마감 임박 순으로 확인하세요.</p></div>{embedded && <Link to="/lastcall?view=list" className="shrink-0 text-sm font-bold text-green-deep">전체 보기</Link>}</div>

    {!embedded && <div className="flex flex-col gap-3 rounded-md bg-surface p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="grid grid-cols-2 rounded-pill border border-line bg-surface p-1" role="group" aria-label="보기 방식">
        {(['list', 'calendar'] as const).map((mode) => <button key={mode} type="button" aria-pressed={view === mode} onClick={() => setView(mode)} className={`min-h-9 rounded-pill px-4 text-sm font-bold ${view === mode ? 'bg-ink text-surface' : 'text-ink-secondary'}`}>{mode === 'list' ? '리스트 보기' : '달력 보기'}</button>)}
      </div>
      <div className="grid grid-cols-[44px_1fr_44px] items-center" aria-label="조회 월">
        <button type="button" onClick={() => changeMonth(-1)} aria-label="이전 달" className="grid size-11 place-items-center rounded-full text-xl text-ink">‹</button>
        <strong className="min-w-[120px] text-center text-sm text-ink">{year}년 {month + 1}월</strong>
        <button type="button" onClick={() => changeMonth(1)} aria-label="다음 달" className="grid size-11 place-items-center rounded-full text-xl text-ink">›</button>
      </div>
    </div>}

    {USE_REAL_API && api.loading ? <LoadingState message="라스트콜 티켓을 불러오는 중이에요." /> : USE_REAL_API && api.error ? <ErrorState error={api.error} title="라스트콜 티켓을 불러오지 못했어요." action={<Button onClick={api.retry}>다시 시도</Button>} /> : view === 'list' ? (
      items.length ? <div className="grid gap-4">{groupedList.map(([key, dateItems]) => <section key={key} aria-labelledby={`lastcall-${key}`} className="grid gap-3"><div className="flex items-center gap-3"><h3 id={`lastcall-${key}`} className="shrink-0 text-sm font-extrabold text-ink">{dayLabel.format(dateItems[0].startsAt)}</h3><span className="h-px flex-1 bg-line" /><span className="text-xs font-bold text-orange-deep">{dateItems.length}개 티켓</span></div>{dateItems.map((item) => <LastcallCard key={item.id} item={item} />)}</section>)}{embedded && items.length > 2 && <Button variant="secondary" onClick={() => setExpanded((value) => !value)}>{expanded ? '접기' : `${items.length - 2}개 더 보기`}</Button>}</div> : <EmptyNote hint="다른 달을 확인하거나 티켓 검색을 이용해 보세요." action={{ label: '티켓 검색', to: '/search' }}>이달에는 라스트콜 티켓이 없어요</EmptyNote>
    ) : <div className="grid gap-4">
      <div className="rounded-md border border-line bg-surface p-1 md:p-3">
        <div className="grid grid-cols-7 text-center text-xs font-bold text-ink-secondary">{'일월화수목금토'.split('').map((day) => <span key={day} className="py-2">{day}</span>)}</div>
        <div className="grid grid-cols-7 gap-0.5 md:gap-1">{calendarCells.map((day, index) => {
          if (day < 1 || day > dayCount) return <span key={`empty-${index}`} aria-hidden="true" className="min-h-12 sm:min-h-16" />
          const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
          const dateItems = byDate.get(key) ?? []
          const count = dateItems.length
          const summaries = summarizePerformances(dateItems)
          const visibleSummaries = summaries.slice(0, 2)
          const hiddenCount = summaries.length - visibleSummaries.length
          const selected = key === selectedDate
          const today = key === todayKey
          const summaryLabel = summaries.map((summary) => `${timeLabel.format(summary.startsAt)} ${summary.title}${summary.listingCount > 1 ? ` ${summary.listingCount}매물` : ''}`).join(', ')
          return <button key={key} type="button" aria-pressed={selected} aria-current={today ? 'date' : undefined} aria-label={`${month + 1}월 ${day}일${today ? ', 오늘' : ''}${count ? `, 라스트콜 ${count}건, ${summaryLabel}` : ''}`} onClick={() => setSelectedDate(key)} className={`relative flex min-h-24 min-w-0 flex-col items-stretch rounded-sm border px-0 py-1.5 text-left text-xs md:px-1.5 ${selected ? 'border-brand-green bg-brand-green-soft text-ink' : today ? 'border-brand-green-line text-brand-green-strong hover:bg-soft' : 'border-transparent text-ink hover:bg-soft'}`}>
            <span className="flex items-center justify-center gap-1 text-sm font-semibold">{day}{today && <span aria-hidden="true" className="size-1.5 rounded-full bg-brand-green" />}</span>
            <span className="mt-1 grid min-w-0 gap-1">{visibleSummaries.map((summary) => <span key={summary.key} className="min-w-0 rounded-[2px] bg-orange-soft px-0.5 py-1 text-ink md:rounded-sm md:border md:border-orange md:px-1">
              <span className="block text-[9px] font-normal leading-3 tabular-nums text-ink-secondary md:truncate md:text-[10px] md:font-extrabold md:leading-none md:text-ink">{timeLabel.format(summary.startsAt)}</span>
              <span className="mt-0.5 line-clamp-2 h-7 break-all text-[11px] font-semibold leading-[14px] md:block md:h-auto md:truncate md:text-[10px] md:font-normal md:leading-none">{summary.title}</span>
              {summary.listingCount > 1 && <span className="mt-0.5 block text-[10px] font-bold leading-none">{summary.listingCount}매물</span>}
            </span>)}</span>
            {hiddenCount > 0 && <span className="mt-1 text-center text-[10px] font-bold leading-none">+{hiddenCount}건</span>}
          </button>
        })}</div>
        <p className="mt-3 text-center text-xs text-ink-secondary">공연 요약이 표시된 날짜를 눌러 티켓을 확인하세요.</p>
      </div>
      <section aria-labelledby="date-summary-title" className="rounded-md border border-brand-green-line bg-brand-green-soft p-3 md:hidden">
        <h2 id="date-summary-title" className="text-sm font-bold text-ink">{Number(selectedDate.slice(5, 7))}월 {Number(selectedDate.slice(8, 10))}일 공연 {selectedSummaries.length}건</h2>
        {selectedSummaries.length ? <ul className="mt-2 grid gap-2">
          {selectedSummaries.map((summary) => <li key={summary.key} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 text-sm">
            <time dateTime={summary.startsAt.toISOString()} className="tabular-nums text-ink-secondary">{timeLabel.format(summary.startsAt)}</time>
            <span className="min-w-0 break-words font-medium text-ink [overflow-wrap:anywhere]">{summary.title}</span>
          </li>)}
        </ul> : <p className="mt-2 text-sm text-ink-secondary">이 날짜에 표시할 공연이 없어요.</p>}
      </section>
      <section aria-live="polite" aria-labelledby="selected-date-title" className="grid gap-3"><h2 id="selected-date-title" className="text-base font-extrabold text-ink">{Number(selectedDate.slice(5, 7))}월 {Number(selectedDate.slice(8, 10))}일 라스트콜</h2>{selectedItems.length ? selectedItems.map((item) => <LastcallCard key={item.id} item={item} />) : <EmptyNote hint="공연 요약이 표시된 다른 날짜를 선택해 보세요.">이 날짜에 라스트콜 티켓이 없어요</EmptyNote>}</section>
    </div>}
  </section>
}
