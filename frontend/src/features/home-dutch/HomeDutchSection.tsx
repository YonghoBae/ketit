import { useEffect, useRef, useState } from 'react'
import Button from '../common/Button'
import { ErrorState, LoadingState } from '../common/AsyncState'
import { presentation, type DutchItem, type DutchLoader } from './model'
import HomeShelf from '../market/HomeShelf'
import DutchCard from './DutchCard'

export default function HomeDutchSection({ load, preview = false, detailPath = (id) => `/tickets/${id}` }: {
  load: DutchLoader
  preview?: boolean
  /** 기존 HTML 샘플 상세의 문자열 ID 연결에만 preview에서 사용한다. */
  detailPath?: (id: number) => string
}) {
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
      const due = snapshot.filter((item) => presentation(item.dutch, now).due)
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

  // 제목 줄은 `HomeShelf`가 그린다. 예전에는 여기서 직접 `<h2>`를 그리면서 그 클래스
  // 문자열을 `HomeShelf`에서 글자 하나까지 베껴 왔다 — 타이포를 한 번 바꾸면 세 곳을
  // 고쳐야 했고, 한 곳을 빼먹으면 홈에 제목이 두 크기로 선다.
  //
  // 이 구획은 카드를 세로로 쌓으므로(2026-09-22) `Carousel`이 아니라 `body`를 쓴다.
  return <HomeShelf title="가격이 내려가는 티켓" to={preview ? undefined : '/dutch'} label="가격이 내려가는 매물 목록" body={<>
    {preview && <p className="text-xs text-muted">미리보기 · 예시 데이터입니다.</p>}
    {loading && <LoadingState message="티켓 가격을 확인하고 있어요." />}
    {error != null ? <ErrorState error={error} title="티켓 가격을 불러오지 못했어요." action={<Button onClick={() => reload.current()}>다시 시도</Button>} />
      : !loading && <ul className="flex min-w-0 flex-col gap-3">
        {items.map((item) => <DutchCard key={item.listingId} item={item} serverNow={serverNow} preview={preview} detailPath={detailPath} />)}
      </ul>}
  </>} />
}
