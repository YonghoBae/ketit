import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { won } from '../../data/mockData'
import Button from '../common/Button'
import { ErrorState, LoadingState } from '../common/AsyncState'
import { presentation, type DutchItem, type DutchLoader } from './model'
import PosterImage from '../common/PosterImage'

export default function HomeDutchSection({ load, preview = false, performanceTitles, detailPath = (id) => `/tickets/${id}` }: {
  load: DutchLoader
  preview?: boolean
  /** 카테고리 목록 응답에 포함된 공연명만 남긴다. Dutch 응답에 없는 장르를 추정하지 않는다. */
  performanceTitles?: ReadonlySet<string>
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

  const visibleItems = performanceTitles
    ? items.filter((item) => performanceTitles.has(item.performanceTitle))
    : items

  return <section aria-labelledby={heading} className="min-w-0 space-y-3">
    <div><h2 id={heading} className="text-xl font-extrabold text-ink">가격이 내려가는 티켓</h2></div>
    {preview && <p className="text-xs text-muted">미리보기 · 예시 데이터입니다.</p>}
    {loading && <LoadingState message="티켓 가격을 확인하고 있어요." />}
    {error != null ? <ErrorState error={error} title="티켓 가격을 불러오지 못했어요." action={<Button onClick={() => reload.current()}>다시 시도</Button>} />
      : !loading && visibleItems.length === 0 ? <p className="rounded-md bg-surface p-6 text-sm text-ink-secondary">지금은 가격이 내려가는 티켓이 없어요.</p>
      : <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-3">
        {visibleItems.map((item) => {
          const state = presentation(item, serverNow)
          return <Link key={item.listingId} to={detailPath(item.listingId)} reloadDocument={preview} className="flex min-w-0 overflow-hidden rounded-md border border-line bg-surface text-ink transition-[border-color,transform] hover:-translate-y-0.5 hover:border-green focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-deep">
            <PosterImage src={item.posterUrl} alt={`${item.performanceTitle} 포스터`} width={120} height={180} className="w-28 shrink-0 bg-soft object-contain sm:w-32" />
            <div className="flex min-w-0 flex-1 flex-col p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium"><span className="rounded-sm bg-orange-soft px-1.5 py-0.5">자동인하</span>{state.label && <span className="text-ink-secondary">{state.label}</span>}</div>
            <h3 className="mt-2 line-clamp-2 break-words text-sm font-bold leading-5 [overflow-wrap:anywhere]">{item.performanceTitle}</h3>
            <p className="mt-1 line-clamp-2 break-words text-xs leading-4 text-ink-secondary [overflow-wrap:anywhere]">{[item.seatGrade, item.floor ? `${item.floor}층` : '', item.zone, item.rowNo ? `${item.rowNo}열` : ''].filter(Boolean).join(' · ')} · {item.quantity}매</p>
            <p className="mt-auto pt-3 break-words text-lg font-bold tabular-nums">{won(item.currentUnitPrice)}<span className="ml-1 text-[11px] font-normal text-ink-secondary">1매당</span></p>
            <p className="mt-1 text-[11px] text-ink-secondary"><span className="line-through">정가 {won(item.faceValue)}</span> · <strong className="font-medium text-brand-green">{item.discountRate}% 할인</strong></p>
            </div>
          </Link>
        })}
      </div>}
  </section>
}
