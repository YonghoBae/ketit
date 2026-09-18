import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { won } from '../../data/mockData'
import Button from '../common/Button'
import { ErrorState, LoadingState } from '../common/AsyncState'
import { countdown, presentation, type DutchItem, type DutchLoader } from './model'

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

  return <section aria-labelledby={heading} className="min-w-0 space-y-3">
    <div><h2 id={heading} className="text-xl font-extrabold text-ink">가격이 내려가는 티켓</h2><p className="mt-1 text-sm text-ink-secondary">현재가와 다음 가격을 비교해 보세요.</p></div>
    {preview && <p className="text-xs text-muted">미리보기 · 예시 데이터입니다.</p>}
    {loading && <LoadingState message="티켓 가격을 확인하고 있어요." />}
    {error != null ? <ErrorState error={error} title="티켓 가격을 불러오지 못했어요." action={<Button onClick={() => reload.current()}>다시 시도</Button>} />
      : !loading && items.length === 0 ? <p className="rounded-md bg-surface p-6 text-sm text-ink-secondary">지금은 가격이 내려가는 티켓이 없어요.</p>
      : <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const state = presentation(item, serverNow)
          return <Link key={item.listingId} to={detailPath(item.listingId)} reloadDocument={preview} className="min-w-0 overflow-hidden rounded-md border border-line bg-surface text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-deep">
            {item.posterUrl ? <img src={item.posterUrl} alt={`${item.performanceTitle} 포스터`} width={320} height={440} className="aspect-[16/9] w-full object-cover sm:aspect-[3/2]" /> : <div aria-hidden="true" className="aspect-[16/9] w-full bg-soft sm:aspect-[3/2]" />}
            <div className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold"><span className="rounded-pill bg-orange-soft px-2 py-1">자동인하</span><span>{state.label}</span></div>
            <h3 className="mt-4 break-words text-lg font-extrabold [overflow-wrap:anywhere]">{item.performanceTitle}</h3>
            <p className="mt-1 break-words text-sm text-ink-secondary [overflow-wrap:anywhere]">{[item.seatGrade, item.floor ? `${item.floor}층` : '', item.zone, item.rowNo ? `${item.rowNo}열` : ''].filter(Boolean).join(' · ')} · {item.quantity}매</p>
            <p className="mt-5 text-xs text-muted">현재 1매 가격</p><p className="break-words text-2xl font-extrabold tabular-nums">{won(item.currentUnitPrice)}</p>
            <p className="mt-1 text-xs text-ink-secondary"><span className="line-through">정가 {won(item.faceValue)}</span> · <strong className="text-brand-green">{item.discountRate}% 할인</strong></p>
            <div className="mt-4 border-t border-line pt-3 text-sm">
              {state.remaining !== null && item.dutch.nextUnitPrice != null && <p>다음 가격 <strong>{won(item.dutch.nextUnitPrice)}</strong></p>}
              {state.remaining !== null && <p className="mt-1 text-brand-green">{state.remaining > 0 ? <>다음 인하까지 <span className="font-bold tabular-nums">{countdown(state.remaining)}</span></> : '최신 가격을 확인하고 있어요.'}</p>}
              <p className="mt-1 text-xs text-muted">최저가 {won(item.dutch.floorPrice)}</p>
            </div>
            </div>
          </Link>
        })}
      </div>}
  </section>
}
