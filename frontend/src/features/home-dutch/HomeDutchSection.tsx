import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { won } from '../../data/mockData'
import Button from '../common/Button'
import { ErrorState, LoadingState } from '../common/AsyncState'
import { presentation, type DutchItem, type DutchLoader } from './model'
import PosterImage from '../common/PosterImage'

/** 좌석 한 줄. 리드 카드와 작은 카드가 같은 문장을 써야 둘이 갈라지지 않는다. */
function seatLine(item: DutchItem) {
  const seat = [item.seatGrade, item.floor ? `${item.floor}층` : '', item.zone, item.rowNo ? `${item.rowNo}열` : '']
    .filter(Boolean).join(' · ')
  return `${seat} · ${item.quantity}매`
}

export default function HomeDutchSection({ load, preview = false, detailPath = (id) => `/tickets/${id}` }: {
  load: DutchLoader
  preview?: boolean
  /** 기존 HTML 샘플 상세의 문자열 ID 연결에만 preview에서 사용한다. */
  detailPath?: (id: number) => string
}) {
  const heading = useId()
  const [items, setItems] = useState<DutchItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [serverNow, setServerNow] = useState(Number.NaN)
  const reload = useRef<() => void>(() => {})

  useEffect(() => {
    let active = true
    let pending = false
    let failed = false
    let snapshot: DutchItem[] = []
    let clockOffset = 0
    const attempted = new Set<string>()
    const controller = new AbortController()
    const refresh = async () => {
      if (pending) return
      pending = true
      setLoading(true)
      setError(null)
      try {
        const next = await load(controller.signal)
        if (!active) return
        snapshot = next.items
        failed = false
        clockOffset = Date.parse(next.pricedAt) - Date.now()
        setServerNow(Date.now() + clockOffset)
        setItems(next.items)
      } catch (cause) {
        if (active) setError(cause)
        failed = true
        snapshot = [] // 실패한 오래된 스냅샷으로 자동 재요청하지 않는다.
      } finally {
        pending = false
        if (active) setLoading(false)
      }
    }
    reload.current = () => { void refresh() }
    void refresh()
    const timer = window.setInterval(() => {
      const now = Date.now() + clockOffset
      setServerNow(now)
      const due = snapshot.filter((item) => presentation(item, now).due)
      const fresh = due.filter((item) => !attempted.has(`${item.listingId}:${item.dutch.nextDropAt}`))
      if (fresh.length && !pending) {
        fresh.forEach((item) => attempted.add(`${item.listingId}:${item.dutch.nextDropAt}`))
        void refresh()
      }
    }, 1000)
    const onVisible = () => { if (!failed && document.visibilityState === 'visible') void refresh() }
    const onFocus = () => { if (!failed) void refresh() }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      controller.abort()
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  // 빈 목록은 구획째 그리지 않는다 — 홈에 "없음"을 네 번 적으면 서비스가 비어 보인다
  // (design-spec §7, frontend/CLAUDE.md). 로딩·오류는 그대로 보인다: 오류는 숨기지 않는다는
  // 규칙이 따로 있다(S15P21B105-200 최종 리뷰 I1).
  if (!loading && error == null && items.length === 0) return null

  // 서버 정렬은 현재가 오름차순이다(LIST-DUTCH-008). 이 구획이 앞세울 것은 싼 값이 아니라
  // 많이 내려간 값이라 할인율로 다시 고른다 — 목록 순서 자체는 서버 것을 그대로 둔다.
  const lead = items.length > 0 ? items.reduce((best, item) => (item.discountRate > best.discountRate ? item : best)) : undefined
  const rest = items.filter((item) => item !== lead)

  return <section aria-labelledby={heading} className="min-w-0 space-y-3">
    <div><h2 id={heading} className="text-[26px] font-extrabold leading-tight tracking-[-0.05em] text-ink [text-wrap:balance]">가격이 내려가는 티켓</h2></div>
    {preview && <p className="text-xs text-muted">미리보기 · 예시 데이터입니다.</p>}
    {loading && <LoadingState message="티켓 가격을 확인하고 있어요." />}
    {error != null ? <ErrorState error={error} title="티켓 가격을 불러오지 못했어요." action={<Button onClick={() => reload.current()}>다시 시도</Button>} />
      : !loading && <div className="flex min-w-0 flex-col gap-3">
        {/* 가장 많이 내려간 매물 하나를 크게 세운다. 이 구획이 파는 것은 목록이 아니라
            "얼마나 내려갔나"라서, 할인율이 카드에서 가장 큰 글자여야 한다. */}
        {lead && (() => {
          const state = presentation(lead, serverNow)
          return <Link to={detailPath(lead.listingId)} reloadDocument={preview} className="flex min-w-0 items-center gap-4 overflow-hidden rounded-lg border border-line bg-surface p-3 text-ink transition-[border-color,transform] hover:-translate-y-0.5 hover:border-green focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-deep sm:gap-5 sm:p-4">
            <PosterImage src={lead.posterUrl} alt={`${lead.performanceTitle} 포스터`} width={168} height={224} className="aspect-[3/4] w-28 shrink-0 rounded-md bg-soft object-cover sm:w-36" />
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="flex items-baseline gap-1 text-brand-green"><span className="text-[40px] font-extrabold leading-none tracking-[-0.05em] tabular-nums sm:text-5xl">{lead.discountRate}</span><span className="text-base font-bold">% 인하</span></p>
              <h3 className="mt-2 line-clamp-2 break-words text-base font-bold leading-snug [overflow-wrap:anywhere]">{lead.performanceTitle}</h3>
              <p className="mt-1 line-clamp-1 break-words text-xs text-ink-secondary [overflow-wrap:anywhere]">{seatLine(lead)}</p>
              <p className="mt-3 flex flex-wrap items-baseline gap-x-2 tabular-nums"><strong className="text-xl font-extrabold">{won(lead.currentUnitPrice)}</strong><s className="text-xs font-normal text-muted">정가 {won(lead.faceValue)}</s></p>
              {state.label && <p className="mt-1 text-[11px] text-ink-secondary">{state.label}</p>}
            </div>
          </Link>
        })()}
        {/* 나머지는 격자다. 가로 스크롤러였는데 이 구획의 `limit` 기본값이 3이라
            (`docs/api/listing-api.md` GET /api/home/dutch-listings) 리드를 뺀 나머지는 늘 두 장이고,
            390px에서 실측하면 scrollWidth와 clientWidth가 둘 다 390이었다 — 넘길 것이 없는데
            카드 폭만 152px로 묶여 오른쪽에 42px이 빈 채로 남았다. 격자는 폭을 채우고,
            limit을 올려도 그대로 접힌다. 데스크톱은 열을 1fr로 두지 않고 13.5rem 고정폭으로
            채운다 — 1200px를 두 장이 나눠 가지면 포스터 카드가 594px까지 부푼다. */}
        {rest.length > 0 && <ul className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fill,minmax(0,13.5rem))]">
          {rest.map((item) => {
            const state = presentation(item, serverNow)
            return <li key={item.listingId} className="min-w-0">
              {/* 리드 카드와 같은 면(테두리·흰 배경)을 쓴다. 예전에는 포스터와 글자만 페이지 위에
                  떠 있어서 한 구획 안에 카드가 두 종류로 보였다. */}
              <Link to={detailPath(item.listingId)} reloadDocument={preview} className="flex h-full min-w-0 flex-col overflow-hidden rounded-lg border border-line bg-surface text-ink transition-[border-color,transform] hover:-translate-y-0.5 hover:border-green focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-deep">
                <span className="relative block">
                  <PosterImage src={item.posterUrl} alt={`${item.performanceTitle} 포스터`} width={174} height={232} className="aspect-[3/4] w-full bg-soft object-cover" />
                  <span className="absolute left-1.5 top-1.5 rounded-sm bg-green-deep px-1.5 py-0.5 text-[11px] font-extrabold text-white">{item.discountRate}%</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col p-2.5">
                  {/* 2.84em = leading-[1.42] 두 줄. 2.4em이면 두 줄짜리 제목이 예약한 자리를 넘겨
                      카드마다 높이가 달라진다. */}
                  <span className="line-clamp-2 min-h-[2.84em] break-words text-[13px] font-medium leading-[1.42] text-ink-secondary [overflow-wrap:anywhere]">{item.performanceTitle}</span>
                  <span className="mt-1 text-[19px] font-extrabold leading-tight tabular-nums">{won(item.currentUnitPrice)}</span>
                  <span className="mt-0.5 text-[11.5px] text-muted">{state.label || seatLine(item)}</span>
                </span>
              </Link>
            </li>
          })}
        </ul>}
      </div>}
  </section>
}
