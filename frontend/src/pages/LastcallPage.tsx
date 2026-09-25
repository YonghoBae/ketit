import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { loadLastcall, loadLastcallCalendar, type LastcallDay, type LastcallItem } from '../api/lastcall'
import { USE_REAL_API } from '../config/runtime'
import { lastcallExtraTickets } from '../data/mockData'
import { useStore } from '../data/store'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import Button from '../features/common/Button'
import { EmptyNote } from '../features/my/ui'
import ApiListingCard from '../features/market/ApiListingCard'
import LastcallSessionCard from '../features/market/LastcallSessionCard'
import { mockListingItem, mockSessionStartsAt } from '../features/market/mockListingItem'

type ViewMode = 'list' | 'calendar'
/**
 * 목업 경로의 한 줄. 목업에는 회차 축이 없어 티켓(매물) 하나가 한 줄이고, 그래서 아래
 * 헬퍼들이 공연+회차로 접고 날짜로 묶는 일을 프론트에서 한다.
 *
 * 실제 API 경로는 `api/lastcall`의 `LastcallItem`(공연×회차)을 쓴다. 두 타입이 이름까지
 * 같으면 어느 쪽 계약인지 읽을 수 없으므로 목업 쪽에 `Mock` 접두사를 붙여 둔다.
 */
type MockLastcallItem = {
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
  card: ReturnType<typeof mockListingItem>
}

/**
 * 같은 **공연의 같은 회차** 매물을 한 장으로 접은 것. 마켓 목록이 매물이 아니라 공연을
 * 단위로 삼는 것과 같은 이유다(`PERF-BROWSE-001`) — 같은 공연이 카드 열 장으로 늘어서면
 * 목록이 읽히지 않는다.
 *
 * 공연이 아니라 공연+회차로 묶는다. 임박 공연의 의미가 "이 회차가 곧 마감"이라, 공연으로만
 * 묶으면 서로 다른 회차가 한 장에 섞인다.
 *
 * **목업 경로 전용이다.** 실제 API는 서버가 회차 단위로 접어 주므로(`PERF-LAST-001`) 한
 * 행이 곧 한 장이고, 프론트가 다시 접으면 같은 규칙이 두 곳에 생긴다.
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
  card: ReturnType<typeof mockListingItem>
}

/**
 * 같은 시각끼리 묶어 시간순으로 세운다. 날짜를 눌러 보는 맥락에서 알고 싶은 것은 "그날 몇
 * 시에 무엇이"라 시간이 축이어야 한다 — 목업은 티켓 배열 순서대로, 실제 API는 회차시각
 * 오름차순으로 오지만 둘 다 이 묶음을 거친다.
 *
 * 시각을 읽는 방법만 호출부가 준다. 목업 줄은 `Date`를, 응답 행은 ISO 문자열을 들고 있어
 * 필드가 다르고, 이 함수가 알아야 하는 것은 구간 머리글에 찍을 문자열뿐이다.
 */
function groupByTime<T>(items: T[], at: (item: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const key = at(item)
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
}

/**
 * 전체보기에서 응답 행을 날짜로 묶는다. 서버가 회차시각 오름차순으로 주므로 각 날짜 안의
 * 순서는 그대로 두고, 날짜 자체만 `YYYY-MM-DD`로 정렬한다(문자열 비교로 충분하다).
 */
function groupByDate(rows: LastcallItem[]): [string, LastcallItem[]][] {
  const groups = new Map<string, LastcallItem[]>()
  for (const row of rows) {
    const key = dateKey(new Date(row.sessionStartsAt))
    groups.set(key, [...(groups.get(key) ?? []), row])
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
}

/**
 * 전체보기의 날짜 줄. `오늘`·`내일`을 먼저 쓰고 그 뒤로는 `9월 25일 (금)`이다 — 앞으로
 * 7일을 위에서 아래로 훑는 화면이라 처음 이틀은 이름이 날짜보다 빨리 읽힌다.
 */
function dayHeading(key: string, today: string) {
  if (key === today) return '오늘'
  if (key === addDays(today, 1)) return '내일'
  const weekday = weekdayLabel.format(new Date(`${key}T00:00:00+09:00`))
  return `${Number(key.slice(5, 7))}월 ${Number(key.slice(8, 10))}일 (${weekday})`
}

function groupBySession(items: MockLastcallItem[]): SessionGroup[] {
  const groups = new Map<string, SessionGroup>()
  items.forEach((item) => {
    const key = `${item.title}|${item.startsAt.getTime()}`
    const current = groups.get(key)
    groups.set(key, current
      ? {
          ...current,
          count: current.count + 1,
          lowestPrice: Math.min(current.lowestPrice, item.price),
          card: { ...current.card, unitPrice: Math.min(current.lowestPrice, item.price) },
          to: item.performanceTo,
          seat: null,
          quantity: null,
        }
      : {
          key, title: item.title, venue: item.venue, startsAt: item.startsAt, poster: item.poster,
          count: 1, lowestPrice: item.price, to: item.to, seat: item.seat, quantity: item.quantity, card: item.card,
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

/**
 * `YYYY-MM-DD`에 날짜를 더한다. **서울 자정을 기준으로 더하고 다시 서울 기준으로 읽는다** —
 * `new Date(key)`로 파싱하면 UTC 자정이 되어, 서울보다 뒤인 시간대에서 돌리면 하루가 밀린다.
 */
function addDays(key: string, days: number) {
  return dateKey(new Date(Date.parse(`${key}T00:00:00+09:00`) + days * 86_400_000))
}

/**
 * 조회 하나의 실패. **어느 질의의 실패인지 함께 들고 있는다.** 그러지 않으면 한 번 실패한
 * 뒤 달을 넘기거나 날짜를 눌러 새 조회가 성공해도 오류 화면이 그대로 남는다 —
 * `useListingSearch`는 새 질의마다 `error`를 `null`로 되돌려서 이 회귀가 없었다. 키가
 * 달라지면 렌더 중에 저절로 사라지므로 효과 안에서 지우는 setState도 필요 없다.
 */
type Failure = { key: string; cause: Error } | null

const failureFor = (failure: Failure, key: string) => (failure?.key === key ? failure.cause : null)

/** 한 조회에서 이어 받을 페이지 수의 상한. 근거는 `drain`의 주석에 있다. */
const MAX_PAGES = 20

/**
 * 한 번에 받아 올 행 수. 서버 상한과 같은 값이다(`PERF-LAST-004`, `MAX_LIMIT = 100`).
 *
 * 기본값 20으로 두면 74개인 날 하루에 네 번, 전체보기 7일이면 수십 번을 왕복한다. 어차피
 * 커서로 끝까지 받을 것이므로 한 번에 많이 받는 편이 요청 수와 화면이 채워지는 시간 둘 다
 * 줄인다.
 */
const PAGE_LIMIT = 100

/** 전체보기가 훑는 날 수. 오늘을 포함해 앞으로 7일이다. */
const FULL_VIEW_DAYS = 7

function monthRange(year: number, month: number) {
  const lastDay = new Date(year, month + 1, 0).getDate()
  return {
    from: `${year}-${String(month + 1).padStart(2, '0')}-01`,
    to: `${year}-${String(month + 1).padStart(2, '0')}-${lastDay}`,
  }
}

/** 한 시각 구간에서 처음 보여주는 카드 수. 나머지는 `나머지 N개 보기`로 편다. */
const SLOT_PREVIEW = 10

/**
 * 한 시각 구간 안의 순서(2026-09-23 결정). **최근 24시간 조회 회원 수(`viewerCount`) 내림차순**,
 * 같으면 정가 대비 최대 할인율, 그다음 매물 수, 회차 식별자다.
 *
 * 서버는 `(시작시각, 회차 식별자)`로만 정렬하므로(`PERF-LAST-001`) 같은 시각 안의 순서는
 * 사실상 등록 순서였다. 앞 10장만 먼저 보여주게 되면서 그 순서가 의미를 갖게 됐다.
 *
 * 처음에는 할인율만 봤다. 그런데 개발 데이터의 10월 7일 14:00 구간(29개)에서 위켄드
 * 내한공연이 할인율 11%로 26번째가 되어 `나머지 보기` 뒤로 숨었다 — 사람들이 가장 찾는
 * 공연이 가장 안 보였다. 그래서 인기를 앞에 두고, 조회가 없는 공연끼리는 할인율로 가른다.
 * 금액순은 쓰지 않는다 — 정가가 싼 소극장이 늘 앞에 온다.
 *
 * 두 키 모두 조회 시각의 함수라 커서 키가 될 수 없어 이 정렬은 화면이 한다. 화면은 어차피
 * 구간을 끝까지 받는다.
 */
function bySlotOrder(a: LastcallItem, b: LastcallItem) {
  return b.viewerCount - a.viewerCount
    || b.maxDiscountRate - a.maxDiscountRate
    || b.listingCount - a.listingCount
    || a.sessionId - b.sessionId
}

/**
 * 한 시각 구간. **앞 10장을 쌓고 나머지는 펼친다**(2026-09-23 결정).
 *
 * 예전에는 구간마다 카드 한 장씩 넘기는 캐러셀이었다. 23:00 한 구간에 13개가 있으면 12번을
 * 넘겨야 끝이 보였고, 넘기기 전에는 몇 장이 뒤에 있는지도 머리글 숫자로만 알 수 있었다.
 * 그렇다고 전부 쌓으면 한 구간이 화면 열 개를 먹는다 — 그래서 10장에서 끊는다. 데스크톱은
 * `DealCard` 목록과 같은 두 열이다.
 *
 * 카드는 호출부가 그리고 순서도 호출부가 정한다 — 실제 API는 회차 카드(`LastcallSessionCard`)를
 * `bySlotOrder`로, 목업은 매물 카드(`ApiListingCard`)를 받은 순서대로 넘긴다. 머리글 숫자는
 * 펼치기 전에도 구간 전체 수다.
 */
function TimeSlot({ at, cards }: { at: string; cards: { key: string; card: ReactNode }[] }) {
  const [expanded, setExpanded] = useState(false)
  const hidden = cards.length - SLOT_PREVIEW
  const visible = expanded || hidden <= 0 ? cards : cards.slice(0, SLOT_PREVIEW)
  return <section aria-label={`${at} 시작`} className="grid min-w-0 gap-3">
    {/* 시간을 한 번만 적는다. 카드마다 반복하면 같은 시각이 열세 번 찍힌다. */}
    <div className="flex items-center gap-3">
      <time className="shrink-0 text-sm font-extrabold tabular-nums text-green-deep">{at}</time>
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
      {/* 라벨과 머리글이 같은 것(공연 수)을 센다. `건`은 카드 안의 `매물 N건`에만 쓴다. */}
      <span className="shrink-0 text-xs text-ink-secondary">{cards.length}개</span>
    </div>
    <ul aria-label={`${at} 시작 공연 ${cards.length}개`} className="grid min-w-0 gap-3 md:grid-cols-2">
      {visible.map(({ key, card }) => <li key={key} className="min-w-0">{card}</li>)}
    </ul>
    {hidden > 0 && (
      <Button variant="secondary" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
        {expanded ? '접기' : `나머지 ${hidden}개 보기`}
      </Button>
    )}
  </section>
}

function summarizePerformances(items: MockLastcallItem[]): CalendarSummary[] {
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

export default function LastcallPage() {
  const now = new Date()
  const todayKey = dateKey(now)
  const [params, setParams] = useSearchParams()
  const requestedDate = params.get('date') ?? ''
  const parsedDate = new Date(`${requestedDate}T00:00:00+09:00`)
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) &&
    Number.isFinite(parsedDate.getTime()) && dateKey(parsedDate) === requestedDate ? requestedDate : null
  // 달력은 보고 있는 달의 날짜별 회차 수다. 어느 달의 것인지 함께 들고 있어야 아래
  // "가장 가까운 날"이 다른 달 값을 보고 고르지 않는다.
  const [calendar, setCalendar] = useState<{ range: string; days: LastcallDay[] }>({ range: '', days: [] })
  /**
   * **날짜를 고르지 않고 들어오면 공연이 있는 가장 가까운 날로 연다**(2026-09-25). 헤더
   * 아이콘·홈 배너 `전체보기`는 `date` 없이 들어오는데, 예전에는 그러면 무조건 오늘이
   * 골라져 오늘 공연이 0개인 날 첫 화면이 `이 날짜에는 임박 공연이 없어요`였다 — 바로 위
   * 달력에는 26일 24개, 27일 16개가 떠 있었다.
   *
   * 오늘을 포함해 오늘 이후, 이번 달 안에서만 찾는다. 달을 넘겨 찾으려면 달력을 한 번 더
   * 불러야 하고, 이번 달에 없으면 오늘의 빈 상태가 곧 사실이다. `date`가 있으면(칸을 눌렀거나
   * 공유 링크) 손대지 않는다 — 비었더라도 그 사람이 고른 날이다. 날짜 모양이 틀린 `date`도
   * "고른 것"으로 보고 지금처럼 오늘로 물러난다.
   */
  const monthOfToday = todayKey.slice(0, 7)
  const nearestDate = !params.has('date') && calendar.range.startsWith(monthOfToday)
    ? calendar.days
        .filter((day) => day.performanceCount > 0 && day.date >= todayKey && day.date.startsWith(monthOfToday))
        .map((day) => day.date)
        .sort()[0] ?? null
    : null
  const selectedDate = validDate ?? nearestDate ?? todayKey
  const year = Number(selectedDate.slice(0, 4))
  const month = Number(selectedDate.slice(5, 7)) - 1
  // **기본은 달력 보기다.** 이 화면의 이름이 공연일을 말하고 주된 사용법도 날짜로 훑는
  // 것이다. 예전 기본값은 `list`였는데, 그때는 실데이터에서 두 보기가 같은 화면이라
  // 기본값이 아무 차이도 만들지 않았다. 이제 갈라지므로 고른다.
  const view: ViewMode = params.get('view') === 'list' ? 'list' : 'calendar'
  // `replace`다. 날짜와 보기는 이 화면 안의 상태이지 이동한 자리가 아닌데, push하면 칸을
  // 누를 때마다 히스토리가 한 칸씩 쌓여 뒤로가기(모바일은 스와이프)가 앱을 벗어나지 못하고
  // 고른 날짜를 거꾸로 되짚는다. 주소는 그대로 남으므로 링크를 공유하거나 새로고침하면
  // 보던 날짜로 돌아오는 것은 같다. 히스토리가 쌓이지 않으니 백바(히스토리 뒤로)도
  // 한 번에 들어오기 전 화면으로 나간다(`AppShell`).
  const updateQuery = (patch: Record<string, string>) => setParams(current => {
    const next = new URLSearchParams(current)
    Object.entries(patch).forEach(([key, value]) => next.set(key, value))
    return next
  }, { replace: true })
  // 날짜를 아직 고르지 않았으면 보기만 바꾼다. 달력이 오기 전에 누르면 오늘이 주소에
  // 박혀, 위의 "가장 가까운 날"이 다시는 돌지 않는다.
  const setView = (value: ViewMode) => updateQuery(params.has('date') ? { view: value, date: selectedDate } : { view: value })
  const setSelectedDate = (date: string) => updateQuery({ date })
  const { tickets } = useStore()
  const range = monthRange(year, month)

  const days = calendar.days
  // 받아 둔 목록은 어느 날짜의 것인지를 함께 들고 있는다. 날짜가 바뀌면 이 값이 곧
  // "아직 안 받았다"가 되므로, 효과 안에서 목록을 비우는 setState가 필요 없다 — 그렇게
  // 하면 렌더가 한 번 더 돌고, 앞 날짜의 카드가 새 날짜 머리글 아래에 스치듯 보인다.
  const [loaded, setLoaded] = useState<{ range: string; rows: LastcallItem[]; cursor: string | null }>(
    { range: '', rows: [], cursor: null },
  )
  const [loadingMore, setLoadingMore] = useState(false)
  const [calendarFailure, setCalendarFailure] = useState<Failure>(null)
  const [listFailure, setListFailure] = useState<Failure>(null)
  const [moreFailure, setMoreFailure] = useState<Failure>(null)
  // `다시 시도`가 두 조회를 다시 돌리는 손잡이다. 오류는 둘 중 어느 쪽에서든 나므로 한
  // 버튼이 둘을 함께 다시 부른다.
  const [reload, setReload] = useState(0)
  // 목록이 조회하는 구간. 달력 보기는 고른 하루, 전체보기는 오늘부터 7일이다. 전체보기가
  // `selectedDate`를 보지 않는 것은 의도다 — 달력에서 고른 날짜와 무관하게 "지금부터
  // 가까운 것"을 보여주는 화면이라, 달력을 만졌다고 훑는 범위가 움직이면 안 된다.
  const listFrom = view === 'list' ? todayKey : selectedDate
  const listTo = view === 'list' ? addDays(todayKey, FULL_VIEW_DAYS - 1) : selectedDate
  const rangeKey = `${listFrom}|${listTo}`
  const fresh = loaded.range === rangeKey
  const rows = fresh ? loaded.rows : []
  const cursor = fresh ? loaded.cursor : null
  // 날짜 없이 들어와 달력을 기다리는 동안은 오늘 목록을 그리지 않는다. 그 사이에 오늘
  // 목록이 먼저 오면 `없어요`가 잠깐 섰다가 가장 가까운 날로 바뀐다.
  const awaitingNearest = USE_REAL_API && view === 'calendar' && !params.has('date') && !calendar.range.startsWith(monthOfToday)
  const loading = USE_REAL_API && (!fresh || loadingMore)
  // 실패는 자기 질의가 현재일 때만 화면에 남는다 — 달을 넘기거나 날짜를 바꾸면 키가
  // 달라져 오류가 렌더 중에 걷힌다.
  const calendarKey = `${range.from}|${range.to}|${reload}`
  const listKey = `${rangeKey}|${reload}`
  const error = failureFor(calendarFailure, calendarKey) ?? failureFor(listFailure, listKey)
  const moreError = failureFor(moreFailure, listKey)
  const retry = () => setReload((value) => value + 1)

  // 달력은 보고 있는 달 전체, 목록은 고른 하루다. 한 응답에 한 달을 담을 수 없어서
  // 가른 것이다 — 2026-09-22 실측으로 10월은 공연×회차 1,303행, 하루 최대 124행이다.
  useEffect(() => {
    if (!USE_REAL_API) return
    const controller = new AbortController()
    loadLastcallCalendar({ from: range.from, to: range.to }, controller.signal)
      .then((received) => setCalendar({ range: `${range.from}|${range.to}`, days: received }))
      .catch((cause: Error) => { if (!controller.signal.aborted) setCalendarFailure({ key: calendarKey, cause }) })
    return () => controller.abort()
  }, [range.from, range.to, reload, calendarKey])

  // 고른 가장 가까운 날을 주소에 남긴다. 화면은 이미 그 날을 그리고 있다(`selectedDate`는
  // 렌더 중에 정해진다) — 이것은 새로고침·공유가 같은 날로 돌아오게 하는 뒤처리다. 칸
  // 누르기와 같은 `replace`라 히스토리가 쌓이지 않는다.
  useEffect(() => {
    if (nearestDate && nearestDate !== todayKey) updateQuery({ date: nearestDate })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `updateQuery`는 매 렌더 새로 만들어진다. 고른 날이 정해질 때만 반응한다
  }, [nearestDate, todayKey])

  /**
   * 조회 구간을 **커서가 마를 때까지** 이어 받는다. `at`이 없으면 첫 페이지다. 구간은
   * 달력 보기면 고른 하루, 전체보기면 오늘부터 7일이고 받는 방식은 둘이 같다.
   *
   * 여기에 `더보기` 버튼이 서 있었다. 그런데 이 화면의 머리글 `공연 N개`는 달력 API가 준
   * 하루 전체 수인데 목록은 기본 `limit=20`짜리 한 페이지뿐이라, 74개인 날은 `공연 74개`
   * 아래에 카드가 20장만 섰다. 구간 머리글의 `N개`도 그 20장 중 제 시각인 것만 세므로
   * 같이 틀렸다. 숫자 둘이 어긋난 채로 "나머지는 눌러서 보세요"를 요구한 셈이라, 버튼을
   * 없애고 화면이 스스로 채우게 한다.
   *
   * `limit`을 키우는 것만으로는 못 고친다 — `PAGE_LIMIT`이 서버 상한과 같은 100인데 하루
   * 최대가 124행(2026-09-22 실측)이라 한 방에 안 담기는 날이 남고, 전체보기 7일은 더하다.
   * 그래서 커서가 여전히 필요하다.
   *
   * 실패하면 **멈춘다**. 스스로 다시 부르면 같은 요청을 무한히 재시도하게 된다 — 이어받기는
   * `다시 시도`를 눌러야 풀린다.
   *
   * 페이지 수에 상한을 둔다. 서버가 커서를 계속 돌려주면(계약 위반이지만 그때가 문제다)
   * 이 재귀가 멈추지 않아 탭이 통째로 굳는다 — 버튼이 있던 시절에는 사용자가 안 누르는
   * 것이 그 브레이크였다. `MAX_PAGES` × `PAGE_LIMIT`이면 2,000행이라, 하루 최대 124행의
   * 열여섯 배이자 10월 한 달 전체(1,303행, 2026-09-22 실측)보다 크다. 상한에 닿으면
   * 조용히 멈춘다 — 받은 것은 그대로 두고, 헛돌지 않게 커서만 버린다.
   */
  const drain = (q: { from: string; to: string; range: string; key: string }, at?: string, signal?: AbortSignal, page = 1) => {
    if (at !== undefined) setLoadingMore(true)
    loadLastcall({ from: q.from, to: q.to, cursor: at, limit: PAGE_LIMIT }, signal)
      .then((received) => {
        const nextCursor = page < MAX_PAGES ? received.nextCursor : null
        // 지우는 것은 **자기 구간의** 실패뿐이다. 무조건 지우면, A의 이어받기가 멈춰 있는
        // 동안 B로 옮겨 B의 이어받기가 실패한 뒤 A의 늦은 성공이 B의 유효한 오류 배너를
        // 걷어 간다 — 사용자는 다시 누를 이유를 잃는다. 키 비교는 `failureFor`와 같은 축이다.
        if (at !== undefined) setMoreFailure((current) => (current?.key === q.key ? null : current))
        // 이어 붙이는 페이지는 구간이 그대로일 때만 받는다. 응답 전에 다른 날짜나 보기로
        // 옮기면 뒤늦게 온 이 페이지가 새 구간의 `loaded`를 덮어써 `fresh`가 거짓이 되고,
        // 재조회를 걸 효과는 이미 다 돌았으므로 아무것도 오지 않는 무한 로딩으로 굳는다.
        // 효과에는 `AbortController`가 있지만 `다시 시도`에서 시작한 호출에는 없다.
        setLoaded((current) => (at === undefined
          ? { range: q.range, rows: received.items, cursor: nextCursor }
          : current.range === q.range
            ? { range: q.range, rows: [...current.rows, ...received.items], cursor: nextCursor }
            : current))
        if (nextCursor) drain(q, nextCursor, signal, page + 1)
        else if (at !== undefined) setLoadingMore(false)
      })
      .catch((cause: Error) => {
        if (signal?.aborted) return
        // 2페이지 실패는 1페이지를 버릴 이유가 아니다. 페이지 전체를 오류로 바꾸지 않고
        // 목록 끝에서만 알린다.
        if (at === undefined) setListFailure({ key: q.key, cause })
        else { setMoreFailure({ key: q.key, cause }); setLoadingMore(false) }
      })
  }

  useEffect(() => {
    if (!USE_REAL_API) return
    const controller = new AbortController()
    drain({ from: listFrom, to: listTo, range: rangeKey, key: listKey }, undefined, controller.signal)
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `drain`은 매 렌더 새로 만들어진다. 이 효과는 구간·재조회에만 반응한다
  }, [listFrom, listTo, rangeKey, reload, listKey])

  const retryMore = () => {
    if (cursor) drain({ from: listFrom, to: listTo, range: rangeKey, key: listKey }, cursor)
  }

  // 달력 칸 숫자는 달력 API가 준 값이다. 목록을 날짜로 묶어 세지 않는다 — 목록은 하루만
  // 받으므로 월 전체를 셀 수 없고, 예전에 그렇게 세던 값은 "제일 싼 100건" 안의 개수였다.
  const countByDate = useMemo(
    () => new Map(days.map((day) => [day.date, day.performanceCount])),
    [days],
  )

  const monthPrefix = selectedDate.slice(0, 7)
  const items = useMemo<MockLastcallItem[]>(() => {
    if (USE_REAL_API) return []
    return [...tickets, ...lastcallExtraTickets].flatMap((ticket) => {
      // `dateLabel`을 시각으로 바꾸는 곳은 `mockSessionStartsAt` 하나다. 여기서 한 번 더
      // 파싱하면서 `new Date(2026, …)`로 만들었더니 그 값이 **브라우저 시간대**의 19:30이
      // 됐고, 화면은 그걸 다시 서울 기준으로 찍는다 — 한국에서만 두 변환이 상쇄돼 맞아
      // 보였다. UTC에서 열면 9/9 19:30 공연이 9/10 04:30으로 밀린다.
      const startsAt = new Date(mockSessionStartsAt(ticket))
      if (!dateKey(startsAt).startsWith(monthPrefix)) return []
      return [{ id: ticket.id, startsAt, title: ticket.title, venue: ticket.venue, seat: `${ticket.seatGrade} ${ticket.seatDetail}`, quantity: Number(ticket.quantityLabel.match(/\d+/)?.[0] ?? 1), price: ticket.price, poster: ticket.poster, to: `/tickets/${ticket.id}`, performanceTo: `/performances/${ticket.id}`, card: mockListingItem(ticket) }]
    })
  }, [monthPrefix, tickets])
  const byDate = useMemo(() => {
    const grouped = new Map<string, MockLastcallItem[]>()
    items.forEach((item) => grouped.set(dateKey(item.startsAt), [...(grouped.get(dateKey(item.startsAt)) ?? []), item]))
    return grouped
  }, [items])

  const firstDay = new Date(year, month, 1).getDay()
  const dayCount = new Date(year, month + 1, 0).getDate()
  const calendarCells = Array.from({ length: Math.ceil((firstDay + dayCount) / 7) * 7 }, (_, index) => index - firstDay + 1)
  // 시간순으로 묶는다. 날짜를 눌러 보는 맥락에서 알고 싶은 건 "그날 몇 시에 무엇이"라
  // 시간이 축이어야 한다.
  // `useMemo`를 두지 않는다. 하루치 수십 건을 묶는 계산이라 비용이 없고, React Compiler가
  // 수동 메모이제이션을 보존하지 못해 오히려 이 컴포넌트 최적화를 통째로 건너뛴다.
  const selectedGroups = groupByTime([...(byDate.get(selectedDate) ?? [])], (item) => timeLabel.format(item.startsAt))
  const rowGroups = groupByTime(rows, (row) => timeLabel.format(new Date(row.sessionStartsAt)))
  // 이 화면의 모든 숫자는 공연(회차) 수다. 카드 한 장이 곧 한 회차이므로 제목·구간 머리글·
  // 달력 칸이 전부 눈에 보이는 카드 수와 맞는다. 매물 수는 카드 안의 `매물 N건`이 맡는다 —
  // 예전에는 제목이 `3건`인데 카드가 두 장이라 어느 쪽이 맞는지 화면만 보고 알 수 없었다.
  // 실데이터의 머리글 숫자는 **달력 API가 준 하루 총 회차 수**다. 받은 행으로 세면 커서가
  // 남아 있는 동안 달력 칸과 머리글이 다른 숫자를 말한다 — 하루 최대 124행(2026-09-22
  // 실측)이라 실제로 벌어지고, `PERF-LAST-007`이 요구하는 것은 "달력 밀도 == 그 날짜
  // 목록의 총 행 수"다. 달력에 없는 날짜(아직 안 왔거나 서버가 빼먹은 경우)만 받은 행
  // 수로 센다 — 카드가 보이는데 머리글이 0이면 그게 또 다른 어긋남이다.
  const selectedCount = USE_REAL_API
    ? countByDate.get(selectedDate) ?? rows.length
    : selectedGroups.reduce((total, [, group]) => total + groupBySession(group).length, 0)
  // 카드를 그릴지 빈 문구를 그릴지는 **받은 행**이 정한다. 머리글 숫자로 가르면 달력이
  // 먼저 와 있는 날에 목록이 오기 전부터 빈 구간이 서고, 달력에 없는 날의 카드는 사라진다.
  const visibleCount = USE_REAL_API ? rows.length : selectedCount
  const orderedItems = useMemo(() => [...items].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()), [items])
  const groupedList = useMemo(() => {
    const groups = new Map<string, MockLastcallItem[]>()
    orderedItems.forEach((item) => {
      const key = dateKey(item.startsAt)
      groups.set(key, [...(groups.get(key) ?? []), item])
    })
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
  }, [orderedItems])

  const changeMonth = (offset: number) => {
    const next = new Date(year, month + offset, 1)
    setSelectedDate(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`)
  }

  const calendarGrid = <div className="rounded-md border border-line bg-surface p-1 md:p-3">
    <div className="grid grid-cols-7 text-center text-xs font-bold text-ink-secondary">{'일월화수목금토'.split('').map((day) => <span key={day} className="py-2">{day}</span>)}</div>
    <div className="grid grid-cols-7 gap-0.5 md:gap-1">{calendarCells.map((day, index) => {
      if (day < 1 || day > dayCount) return <span key={`empty-${index}`} aria-hidden="true" className="min-h-12" />
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      const summaries = USE_REAL_API ? [] : summarizePerformances(byDate.get(key) ?? [])
      const count = USE_REAL_API ? countByDate.get(key) ?? 0 : summaries.length
      const selected = key === selectedDate
      const today = key === todayKey
      // 실데이터 경로에서는 빈 문자열이다. 달력 API는 제목을 주지 않는다 — 칸에는 건수만
      // 싣기로 했으므로 줄 이유도 없고, 그래서 읽어 주는 문구도 건수까지다.
      const summaryLabel = summaries.map((summary) => `${timeLabel.format(summary.startsAt)} ${summary.title}${summary.listingCount > 1 ? ` 매물 ${summary.listingCount}건` : ''}`).join(', ')
      // 칸에는 밀도만 싣는다. 제목은 아래 목록이 제대로 그리므로 여기서 9~11px로 두 번
      // 그릴 이유가 없다 — 모바일 칸 크기에서 제목 칩은 읽히지 않고 한글이 아무 데서나 끊겼다.
      //
      // 점이 아니라 숫자다. 점을 세는 방식은 3개까지만 정확하고 그 위는 `● ● ● 6`처럼
      // 규칙이 둘로 갈린다. 임박 공연에서 알고 싶은 건 "몇 개 남았나"라 숫자가 곧 답이다.
      return <button key={key} type="button" aria-pressed={selected} aria-current={today ? 'date' : undefined} aria-label={`${month + 1}월 ${day}일${today ? ', 오늘' : ''}${count ? `, 임박 공연 ${count}개${summaryLabel ? `, ${summaryLabel}` : ''}` : ''}`} onClick={() => setSelectedDate(key)} className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-sm border py-2 ${selected ? 'border-brand-green bg-brand-green-soft' : 'border-transparent hover:bg-soft'}`}>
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

  // 고른 하루. 실데이터와 목업이 카드만 다르고 나머지 구조는 같다 — 머리글·구간 묶음·빈
  // 상태를 두 벌로 두면 반드시 갈라진다.
  // 구간이 한 페이지를 넘으면 `drain`이 스스로 이어 받는다. 여기 남는 것은 그 진행과
  // 실패뿐이다 — 누를 것은 실패했을 때의 `다시 시도`밖에 없다. 두 보기가 같은 꼬리를 쓴다.
  const tail = cursor !== null && (moreError
    ? <ErrorState error={moreError} title="다음 페이지를 불러오지 못했어요." action={<Button variant="secondary" onClick={retryMore} disabled={loadingMore}>다시 시도</Button>} />
    : <LoadingState message="남은 공연을 불러오는 중이에요." />)

  /**
   * 전체보기. 달력을 접고 오늘부터 7일을 시간순으로 훑는다.
   *
   * 날짜마다 구분 머리글을 두고 그 아래에 시각 구간을 쌓는다. 달력 보기의 머리글과 달리
   * 건수를 **받은 행에서 센다** — 이 보기는 구간 전체를 끝까지 받으므로 그 값이 곧 참이다.
   * 달력 API의 하루 총계를 빌려 오지 않는 이유는 그것이 7일치를 한 번에 주지도 않고,
   * 눈에 보이는 카드 수와 다른 숫자를 만들 이유도 없기 때문이다.
   */
  const fullSection = <section aria-live="polite" aria-labelledby="full-view-title" className="grid min-w-0 gap-5">
    <h2 id="full-view-title" className="sr-only">오늘부터 {FULL_VIEW_DAYS}일간의 임박 공연</h2>
    {loading && !rows.length
      ? <LoadingState message="임박 공연을 불러오는 중이에요." />
      : rows.length
        ? groupByDate(rows).map(([day, dayRows]) => <section key={day} aria-labelledby={`lastcall-day-${day}`} className="grid min-w-0 gap-3">
            {/* 날짜 줄은 구간 머리글(시각)보다 커야 위계가 읽힌다. 달력 보기의 머리글과
                같은 `text-lg`를 쓰되 스크롤을 따라 붙이지는 않는다 — 날짜가 여럿이라
                붙이면 머리글이 서로를 밀어낸다. */}
            <div className="flex items-center justify-between gap-3">
              <h3 id={`lastcall-day-${day}`} className="text-lg font-extrabold text-ink">{dayHeading(day, todayKey)}</h3>
              <span className="shrink-0 rounded-pill bg-brand-green-soft px-3 py-1 text-xs font-bold text-green-deep">공연 {dayRows.length}개</span>
            </div>
            <div className="grid min-w-0 gap-5">
              {groupByTime(dayRows, (row) => timeLabel.format(new Date(row.sessionStartsAt)))
                .map(([at, group]) => <TimeSlot key={at} at={at} cards={[...group].sort(bySlotOrder).map((row) => ({ key: String(row.sessionId), card: <LastcallSessionCard item={row} /> }))} />)}
            </div>
          </section>)
        : <EmptyNote hint="달력 보기로 다른 날짜를 확인해 보세요." action={{ label: '티켓 검색', to: '/search' }}>앞으로 {FULL_VIEW_DAYS}일간 임박 공연이 없어요</EmptyNote>}
    {tail}
  </section>

  const daySection = <section aria-live="polite" aria-labelledby="selected-date-title" className="grid min-w-0 gap-3">
    {/* 날짜 머리글은 모바일에서만 스크롤을 따라 붙는다. PC에서는 본문과 함께 스크롤된다. 구간을 내려가다 보면 지금 보는 날짜가 화면에서
        사라져 어느 날인지 알 수 없었다. 백바(52px) 바로 아래에 붙이고 배경을 페이지와 같은
        `bg-page`로 둔다 — 구분선이나 그림자를 그리면 붙지 않은 상태에서도 줄이 보여, 안 그래도
        선이 많은 화면에 가로줄이 하나 더 생긴다. 카드가 흰색이라 경계는 배경 차이로 충분하다. */}
    <h2 id="selected-date-title" className="sticky top-13 z-10 -mx-4 flex items-center justify-between gap-3 bg-page px-4 py-3 md:static">
      <span className="text-lg font-extrabold text-ink">{Number(selectedDate.slice(5, 7))}월 {Number(selectedDate.slice(8, 10))}일 ({weekdayLabel.format(new Date(`${selectedDate}T00:00:00+09:00`))})</span>
      {/* 달력에서 고른 칸과 같은 초록이다. `이 날짜를 보고 있다`가 위아래로 이어진다. */}
      <span className="shrink-0 rounded-pill bg-brand-green-soft px-3 py-1 text-xs font-bold text-green-deep">공연 {selectedCount}개</span>
    </h2>
    {/* 구간 사이는 20px, 머리글과 첫 구간은 12px이다 — 머리글이 자기 목록에 붙어야 한다. */}
    <div className="grid min-w-0 gap-5">
      {awaitingNearest || (loading && !rows.length)
        ? <LoadingState message="임박 공연을 불러오는 중이에요." />
        : visibleCount
          ? (USE_REAL_API
              ? rowGroups.map(([at, group]) => <TimeSlot key={`${selectedDate}-${at}`} at={at} cards={[...group].sort(bySlotOrder).map((row) => ({ key: String(row.sessionId), card: <LastcallSessionCard item={row} /> }))} />)
              : selectedGroups.map(([at, group]) => <TimeSlot key={`${selectedDate}-${at}`} at={at} cards={groupBySession(group).map((session) => ({ key: session.key, card: <ApiListingCard item={session.card} compact href={session.to} listingCount={session.count} actionLabel={session.count > 1 ? '매물 보기' : '티켓 보기'} /> }))} />))
          : <EmptyNote hint="공연 수가 표시된 다른 날짜를 선택해 보세요.">이 날짜에는 임박 공연이 없어요</EmptyNote>}
      {tail}
    </div>
  </section>

  return <section className="grid gap-5" aria-labelledby="lastcall-title">
    <h1 id="lastcall-title" className="sr-only">공연일로 찾는 임박 공연</h1>

    <div className="flex flex-col gap-3 rounded-md bg-surface p-3 sm:flex-row sm:items-center sm:justify-between">
      {/* 달력이 왼쪽이다. 이 화면의 기본 진입은 헤더 달력 아이콘이고, 날짜로 훑는 것이
          임박 공연의 주된 사용법이다 — 왼쪽이 먼저 읽히고, 기본값도 달력 보기다. */}
      <div className="grid grid-cols-2 rounded-pill border border-line bg-surface p-1" role="group" aria-label="보기 방식">
        {(['calendar', 'list'] as const).map((mode) => <button key={mode} type="button" aria-pressed={view === mode} onClick={() => setView(mode)} className={`min-h-11 rounded-pill px-4 text-sm font-bold ${view === mode ? 'bg-ink text-surface' : 'text-ink-secondary'}`}>{mode === 'list' ? '목록 보기' : '달력 보기'}</button>)}
      </div>
      {/* 월 이동은 달력이 있을 때만 그린다. 실데이터 전체보기는 오늘부터 7일이라 달과
          무관하고, 거기 화살표를 남겨 두면 눌러도 목록이 그대로인 죽은 컨트롤이 된다 —
          방금 고친 보기 토글이 바로 그 상태였다. 목업 경로의 리스트 보기는 여전히 달
          전체를 묶어 보여주므로 거기서는 남긴다. */}
      {(view === 'calendar' || !USE_REAL_API) && <div className="grid grid-cols-[44px_1fr_44px] items-center" aria-label="조회 월">
        <button type="button" onClick={() => changeMonth(-1)} aria-label="이전 달" className="grid size-11 place-items-center rounded-full text-xl text-ink">‹</button>
        <strong className="min-w-[120px] text-center text-sm text-ink">{year}년 {month + 1}월</strong>
        <button type="button" onClick={() => changeMonth(1)} aria-label="다음 달" className="grid size-11 place-items-center rounded-full text-xl text-ink">›</button>
      </div>}
    </div>

    {/* 두 보기가 **실제로 다른 것을 그린다**(2026-09-23). 달력 보기는 달력 격자 + 고른
        하루, 전체보기는 달력을 접고 오늘부터 7일이다.
        예전에는 실데이터 경로가 `view`를 보지 않고 둘 다 `{달력}{하루}`를 그렸다. 목록이
        하루만 오던 시절에는 달력을 떼면 리스트 보기에 남는 내비게이션이 월 화살표뿐이고
        `changeMonth`는 그 달 1일로 옮기므로, 도달할 수 있는 날짜가 진입 시 `date`와 각 달
        1일뿐이었기 때문이다 — 10월 15일을 보려면 달력 보기로 되돌아가야 했다. 지금은
        전체보기가 날짜를 고르는 화면이 아니라 "지금부터 가까운 것"을 훑는 화면이라 그
        함정이 없다. 임의 날짜 접근은 달력 보기가 맡는다.
        전체보기를 상한 없는 무한 스크롤로 열지 않는 이유는 설계 문서 §7.3에 있다 — 10월
        한 달이 1,303행이라, 끝이 없으면 스크롤해도 가까운 날짜만 계속 나와 "임박해야
        팔린다"는 오해를 화면이 만든다.
        목업 경로는 회차 축이 없어 기존 그대로 남긴다(지어낼 근거가 없다) — 거기서는 리스트
        보기가 여전히 월 전체를 날짜로 묶어 보여주므로 막히지 않는다. */}
    {USE_REAL_API ? (
      error
        ? <ErrorState error={error} title="임박 공연을 불러오지 못했어요." action={<Button onClick={retry}>다시 시도</Button>} />
        : view === 'list' ? fullSection : <div className="grid gap-4">{calendarGrid}{daySection}</div>
    ) : view === 'list' ? (
      items.length ? <div className="grid min-w-0 gap-4">{groupedList.map(([key, dateItems]) => <section key={key} aria-labelledby={`lastcall-${key}`} className="grid min-w-0 gap-3"><div className="flex items-center gap-3"><h3 id={`lastcall-${key}`} className="shrink-0 text-sm font-extrabold text-ink">{dayLabel.format(dateItems[0].startsAt)}</h3><span className="h-px flex-1 bg-line" /><span className="text-xs font-bold text-orange-deep">공연 {groupBySession(dateItems).length}개</span></div><div className="grid min-w-0 gap-3 sm:grid-cols-2">{groupBySession(dateItems).map((group) => <ApiListingCard key={group.key} item={group.card} href={group.to} listingCount={group.count} actionLabel={group.count > 1 ? '매물 보기' : '티켓 보기'} />)}</div></section>)}</div> : <EmptyNote hint="다른 달을 확인하거나 티켓 검색을 이용해 보세요." action={{ label: '티켓 검색', to: '/search' }}>이달에는 임박 공연이 없어요</EmptyNote>
    ) : <div className="grid gap-4">
      {calendarGrid}
      {/* 날짜별 요약 상자를 두지 않는다. 바로 아래 카드 목록이 같은 `selectedItems`를 그리므로
          같은 17건을 시간+제목 목록과 카드로 두 번 보여주게 된다. 게다가 그 상자는 `md:hidden`
          이라 화면이 좁은 모바일에서만 중복이 생겼다. 건수는 목록 제목이 그대로 싣는다. */}
      {daySection}
    </div>}
  </section>
}
