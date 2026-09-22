import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { won } from '../../data/mockData'
import Button from '../common/Button'
import { ErrorState, LoadingState } from '../common/AsyncState'
import { countdown, presentation, type DutchItem, type DutchLoader } from './model'
import PosterImage from '../common/PosterImage'
import HomeShelf from '../market/HomeShelf'

/** 좌석 한 줄. 모든 카드가 같은 문장을 써야 카드끼리 갈라지지 않는다. */
function seatLine(item: DutchItem) {
  const seat = [item.seatGrade, item.floor ? `${item.floor}층` : '', item.zone, item.rowNo ? `${item.rowNo}열` : '']
    .filter(Boolean).join(' · ')
  return `${seat} · ${item.quantity}매`
}

/**
 * 이 구획의 본문 한 줄 — `다음 174,000원 · 00:42:10`. 승인 시안(`prototype_04_lastcall.html`의
 * `dutch-card`)이 카드의 절반을 여기에 쓰고, `frontend/DESIGN.md`가 인하 예고를
 * `{color.green-deep}` 글자로 못박았다.
 *
 * 서버가 준 `nextUnitPrice`를 그대로 적는다 — 프론트가 다음 가격을 계산하지 않는다는 규칙은
 * 현재가와 똑같이 여기에도 적용된다(`home-dutch/README.md`).
 */
function dropLine(item: DutchItem, state: ReturnType<typeof presentation>) {
  if (state.remaining === null || item.dutch.nextUnitPrice === null) return state.label
  return `다음 ${won(item.dutch.nextUnitPrice)} · ${countdown(state.remaining)}`
}

/**
 * 정가에서 최저가까지 얼마나 내려왔는가(%). 최저가에 닿으면 가득 찬다.
 *
 * 남은 시간이 아니라 내려온 값을 재는 이유는, 한 카드의 막대가 1초마다 조금씩 차면
 * "다음 인하까지"와 같은 말이 되어 바로 위 줄과 중복되기 때문이다. 이 막대는 매물끼리
 * 비교되는 값 — 어느 것이 바닥에 가까운가 — 을 말한다.
 *
 * `faceValue <= floorPrice`는 정상 데이터가 아니지만(정가보다 높은 최저가) 0으로 나누지
 * 않도록 가득 찬 것으로 본다.
 */
function dropProgress(item: DutchItem) {
  const span = item.faceValue - item.dutch.floorPrice
  if (span <= 0) return 100
  return Math.min(100, Math.max(0, Math.round(((item.faceValue - item.currentUnitPrice) / span) * 100)))
}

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

  // 제목 줄은 `HomeShelf`가 그린다. 예전에는 여기서 직접 `<h2>`를 그리면서 그 클래스
  // 문자열을 `HomeShelf`에서 글자 하나까지 베껴 왔다 — 타이포를 한 번 바꾸면 세 곳을
  // 고쳐야 했고, 한 곳을 빼먹으면 홈에 제목이 두 크기로 선다.
  //
  // 이 구획은 카드를 세로로 쌓으므로(2026-09-22) `Carousel`이 아니라 `body`를 쓴다.
  return <HomeShelf title="가격이 내려가는 티켓" label="가격이 내려가는 매물 목록" body={<>
    {preview && <p className="text-xs text-muted">미리보기 · 예시 데이터입니다.</p>}
    {loading && <LoadingState message="티켓 가격을 확인하고 있어요." />}
    {error != null ? <ErrorState error={error} title="티켓 가격을 불러오지 못했어요." action={<Button onClick={() => reload.current()}>다시 시도</Button>} />
      : !loading && <ul className="flex min-w-0 flex-col gap-3">
        {items.map((item) => {
          const state = presentation(item, serverNow)
          return <li key={item.listingId} className="min-w-0">
            <Link to={detailPath(item.listingId)} reloadDocument={preview} className="flex min-w-0 items-stretch gap-3 overflow-hidden rounded-lg border border-line bg-surface p-3 text-ink transition-[border-color,transform] hover:-translate-y-0.5 hover:border-green focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-deep">
              <PosterImage src={item.posterUrl} alt={`${item.performanceTitle} 포스터`} width={120} height={160} className="aspect-[3/4] w-20 shrink-0 self-start rounded-md bg-soft object-cover" />
              <div className="flex min-w-0 flex-1 flex-col">
                <h3 className="line-clamp-1 break-words text-[13px] font-medium leading-[1.42] text-ink-secondary [overflow-wrap:anywhere]">{item.performanceTitle}</h3>
                <p className="line-clamp-1 break-words text-[11.5px] text-muted [overflow-wrap:anywhere]">{seatLine(item)}</p>
                <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1 tabular-nums">
                  <strong className="text-[19px] font-extrabold leading-tight">{won(item.currentUnitPrice)}</strong>
                  {/* 배지는 가격 바로 옆에 둔다. 정가를 사이에 끼우면 375px에서 배지만 다음 줄로
                      밀려 혼자 한 줄을 차지했다. 줄이 모자라면 덜 중요한 정가가 밀려야 한다. */}
                  {item.discountRate > 0 && <span className="rounded-sm bg-green-deep px-1.5 py-0.5 text-[11px] font-extrabold leading-none text-white">{item.discountRate}% 인하</span>}
                  <s className="text-[11.5px] font-normal text-muted">정가 {won(item.faceValue)}</s>
                </p>
                {/* 이 구획이 파는 것은 "얼마인가"가 아니라 "얼마로, 언제 내려가는가"다. 값이 아직
                    확정되지 않은 상태(`가격 확인 중`)도 같은 자리에 같은 크기로 적는다 — 상태마다
                    줄이 생겼다 없어지면 1초마다 카드 높이가 흔들린다. */}
                <p className="mt-1 text-[11.5px] font-semibold leading-tight text-green-deep tabular-nums">{dropLine(item, state)}</p>
                {/* 정가에서 최저가까지 얼마나 내려왔는지. 위 문장과 같은 값을 다르게 말할 뿐이라
                    보조기기에는 숨긴다. 폭 전환은 compositor 친화 속성이 아니지만 1초에 한 번,
                    재조회가 새 가격을 가져온 순간에만 움직인다. */}
                <span aria-hidden className="mt-1.5 block h-1 overflow-hidden rounded-pill bg-soft">
                  <span className="block h-full rounded-pill bg-green-deep transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${dropProgress(item)}%` }} />
                </span>
              </div>
            </Link>
          </li>
        })}
      </ul>}
  </>} />
}
