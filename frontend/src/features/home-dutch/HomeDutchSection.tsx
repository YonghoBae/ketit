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
        {rest.length > 0 && <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto scroll-pl-4 px-4 pb-1 [scrollbar-width:none] md:-mx-6 md:scroll-pl-6 md:px-6 [&::-webkit-scrollbar]:hidden">
          {rest.map((item) => {
            const state = presentation(item, serverNow)
            return <li key={item.listingId} className="w-[9.5rem] shrink-0 snap-start">
              <Link to={detailPath(item.listingId)} reloadDocument={preview} className="flex min-w-0 flex-col text-ink transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-deep">
                <span className="relative block">
                  <PosterImage src={item.posterUrl} alt={`${item.performanceTitle} 포스터`} width={152} height={203} className="aspect-[3/4] w-full rounded-md bg-soft object-cover" />
                  <span className="absolute left-1.5 top-1.5 rounded-sm bg-green-deep px-1.5 py-0.5 text-[11px] font-extrabold text-white">{item.discountRate}%</span>
                </span>
                <span className="mt-2 line-clamp-2 min-h-[2.4em] break-words text-[13px] font-medium leading-[1.42] text-ink-secondary [overflow-wrap:anywhere]">{item.performanceTitle}</span>
                <span className="mt-1 text-lg font-extrabold tabular-nums">{won(item.currentUnitPrice)}</span>
                <span className="mt-0.5 text-[11px] text-muted">{state.label || seatLine(item)}</span>
              </Link>
            </li>
          })}
        </ul>}
      </div>}
  </section>
}
