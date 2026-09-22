import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { ApiError, type ListingStatus, type OwnedListing, type OwnedListingPage, type SellerOrderItem } from '../api'
import { useAuth } from '../auth/AuthProvider'
import { won } from '../data/mockData'
import Button from '../features/common/Button'
import Modal from '../features/common/Modal'
import { buttonClass } from '../features/common/buttonStyles'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import { EmptyNote, TabBar } from '../features/my/ui'
import { sessionAt } from '../features/common/datetime'
import { seoulInput } from '../features/sell/listingForm'
import { countdown, presentation } from '../features/home-dutch/model'
import { listingWorkspace } from '../features/sell/workspace'

const states: Record<ListingStatus, string> = { AVAILABLE: '판매 가능', RESERVED: '예약 중', PAYMENT_PENDING: '결제 중', SOLD: '판매 완료', SUSPENDED_BY_POLICY: '판매 정지' }
/**
 * 정산 상태. 값 목록의 정본은 `docs/requirements/automatic-purchase-requirements.md` §3
 * (`settlement = REQUESTED, UNKNOWN, SUCCEEDED, FAILED, REVIEW_REQUIRED`)이다.
 * 여기서 옮기는 것은 **화면에 보이는 말뿐**이고 값 자체는 손대지 않는다 — 판매자가
 * 가장 먼저 찾는 "내 돈이 어디까지 왔나"가 영어 enum으로 나와 있었다.
 */
const settlementLabels: Record<string, string> = {
  REQUESTED: '요청됨', UNKNOWN: '확인 중', SUCCEEDED: '완료', FAILED: '실패', REVIEW_REQUIRED: '점검 중',
}
/**
 * 자동인하 매물의 살아 있는 줄 — `다음 142,000원 · 00:02:41`.
 *
 * <p>홈 자동인하 구획(`home-dutch`)과 같은 함수·같은 문장·같은 색을 쓴다. 두 화면이 같은 것을
 * 다르게 말하면 판매자가 자기 매물을 두 번 해석해야 한다.
 *
 * <p>값이 아직 없는 상태(`가격 확인 중`)도 같은 자리에 같은 크기로 적는다 — 상태마다 줄이
 * 생겼다 없어지면 1초마다 카드 높이가 흔들린다(홈에서 겪은 것과 같은 이유).
 */
function dropLine(dutch: NonNullable<OwnedListing['dutch']>, serverNow: number) {
  const state = presentation(dutch, serverNow)
  if (state.remaining === null || dutch.nextUnitPrice == null) return state.label
  return `다음 ${won(dutch.nextUnitPrice)} · ${countdown(state.remaining)}`
}

type Action = 'hide' | 'remove' | 'reactivate'
const actionLabels = { hide: '숨기기', remove: '삭제', reactivate: '다시 판매하기' }

/**
 * 판매자가 보는 화면은 이 하나다. 예전에는 `/my/sales`(탭으로 거르는 목록)와
 * `/my/listings`(드롭다운으로 거르는 목록)가 따로 있었고, 같은 `listingApi.mine()`을
 * 읽으면서 한쪽에만 수정·삭제가, 다른 쪽에만 판매 내역이 있었다. 매물을 고치려면
 * 두 화면을 오가야 했고 `/my/sales`의 카드에는 `/my/listings`로 보내는 버튼까지 있었다.
 *
 * 세 가지를 보는 축이 다르므로 탭으로 가른다. `판매 중`·`숨긴 매물`은 매물이고
 * `판매 내역`은 주문이라 출처가 다르다 — 그래서 필터가 아니라 탭이다.
 */
const views = ['selling', 'sold', 'hidden'] as const
type View = (typeof views)[number]
export default function MyListingsPage() {
  const { token } = useAuth()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const requestedStatus = params.get('status')
  const status = requestedStatus && Object.hasOwn(states, requestedStatus) ? requestedStatus as ListingStatus : undefined
  const requestedView = params.get('view')
  const view: View = views.includes(requestedView as View) ? requestedView as View : 'selling'
  const deleted = view === 'hidden'
  const [sold, setSold] = useState<SellerOrderItem[] | null>(null)
  // 매물별 받은 제안 건수. 실패해도 목록은 그대로 그린다 — 건수는 부가 정보다.
  const [offerCounts, setOfferCounts] = useState<Record<number, number>>({})
  const [page, setPage] = useState<OwnedListingPage | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [retry, setRetry] = useState(0)
  const [confirmation, setConfirmation] = useState<{ item: OwnedListing; action: Action } | null>(null)
  const [actionError, setActionError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string>(location.state?.notice ?? '')
  const request = useRef(0)
  const mutating = useRef(false)
  // 카운트다운 기준은 서버 시각이다(`pricedAt`). 기기 시계가 틀어져 있어도 남은 시간이 맞는다.
  const [serverNow, setServerNow] = useState(Number.NaN)
  const clockOffset = useRef(0)
  // 자동 갱신은 목록을 지우지 않는다 — 1초마다 화면이 비었다 돌아오면 못 쓴다.
  const silent = useRef(false)
  const refreshedFor = useRef('')
  useEffect(() => {
    const generation = ++request.current
    // Filter changes start a new server cursor sequence; discard the old page.
    // eslint-disable-next-line react/set-state-in-effect
    if (!silent.current) { setLoading(true); setPage(null) }
    // eslint-disable-next-line react/set-state-in-effect
    setError(null); setMore(false)
    silent.current = false
    if (!token) { setError(new Error('로그인이 필요합니다.')); setLoading(false); return }
    listingWorkspace.mine(token, { status, deleted, limit: 20 }).then((result) => {
      if (generation === request.current) setPage(result)
    }).catch((cause) => { if (generation === request.current) setError(cause) }).finally(() => { if (generation === request.current) setLoading(false) })
    const invalidate = () => { request.current++ }; return invalidate
  }, [token, status, deleted, retry])

  useEffect(() => {
    if (!page) return
    clockOffset.current = Date.parse(page.pricedAt) - Date.now()
    // Sync the countdown clock to the page the server just priced.
    // eslint-disable-next-line react/set-state-in-effect
    setServerNow(Date.now() + clockOffset.current)
  }, [page])

  // 인하 시각이 지나면 값이 멈춘 채로 남는다. 그 순간에만 조용히 다시 읽어 현재가를 따라 내린다.
  useEffect(() => {
    const dutchItems = page?.items.filter((item) => item.dutch) ?? []
    if (!dutchItems.length) return
    const timer = window.setInterval(() => {
      const now = Date.now() + clockOffset.current
      setServerNow(now)
      const due = dutchItems.filter((item) => presentation(item.dutch!, now).due)
      const key = due.map((item) => `${item.listingId}:${item.dutch!.nextDropAt}`).join(',')
      // 같은 하락에 대해 한 번만 재조회한다. 응답이 오기 전까지 계속 `due`이므로 키로 막는다.
      if (key && key !== refreshedFor.current) { refreshedFor.current = key; silent.current = true; setRetry((value) => value + 1) }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [page])

  // 매물 목록과 따로 읽는다. 이쪽이 실패해도 매물이 안 보이면 안 되고, 반대도 마찬가지다.
  useEffect(() => {
    if (!token) return
    let active = true
    listingWorkspace.pendingOfferCounts(token)
      .then((counts) => { if (active) setOfferCounts(counts) })
      .catch(() => { if (active) setOfferCounts({}) })
    return () => { active = false }
  }, [token, retry])
  useEffect(() => {
    if (view !== 'sold' || !token) return
    let active = true
    listingWorkspace.soldOrders(token, { limit: 20 })
      .then((result) => { if (active) setSold(result.items) })
      .catch((cause) => { if (active) setError(cause) })
    return () => { active = false }
  }, [view, token, retry])
  const loadMore = async () => {
    if (!token || !page?.nextCursor || more) return
    const generation = request.current
    setMore(true); setError(null)
    try {
      const result = await listingWorkspace.mine(token, { status, deleted, limit: 20, cursor: page.nextCursor })
      if (generation === request.current) setPage((current) => current && ({ ...result, items: [...current.items, ...result.items.filter((item) => !current.items.some((old) => old.listingId === item.listingId))] }))
    } catch (cause) { if (generation === request.current) setError(cause) }
    finally { if (generation === request.current) setMore(false) }
  }
  const changeFilter = (name: string, value: string) => {
    setParams((previous) => { const next = new URLSearchParams(previous); if (value) next.set(name, value); else next.delete(name); return next })
  }
  const changeView = (next: string) => {
    // 상태 필터는 `판매 중`에서만 뜻이 있다. 탭을 옮길 때 남겨 두면 빈 목록이 나온다.
    setParams(next === 'selling' ? {} : { view: next })
  }
  const act = async () => {
    if (!confirmation || !token || mutating.current) return
    mutating.current = true; setBusy(true); setActionError(null)
    try {
      await listingWorkspace[confirmation.action](token, confirmation.item.listingId, confirmation.item.version)
      setNotice(`${actionLabels[confirmation.action]} 요청이 완료되었습니다. 최신 상태를 확인해주세요.`)
      setConfirmation(null); setRetry((value) => value + 1)
    } catch (cause) { setActionError(cause) }
    finally { mutating.current = false; setBusy(false) }
  }
  return <div className="grid gap-5">
    <div className="flex items-center justify-end gap-3"><h1 className="sr-only">판매 관리</h1><Link className={buttonClass()} to="/sell">판매 등록</Link></div>
    {notice && <p role="status" className="rounded-md bg-green-soft p-3 text-sm">{notice}</p>}
    <TabBar
      active={view}
      onSelect={changeView}
      tabs={[{ id: 'selling', label: '판매 중' }, { id: 'sold', label: '판매 내역' }, { id: 'hidden', label: '숨긴 매물' }]}
    />
    {view === 'selling' && <label className="grid gap-2 text-sm font-bold">매물 상태<select className="min-h-12 rounded-md border border-line bg-surface px-3 text-ink" value={status ?? ''} onChange={(event) => changeFilter('status', event.target.value)}><option value="">전체 상태</option>{Object.entries(states).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
    {view === 'sold' && <>
      {sold === null && !error && <LoadingState />}
      {sold?.length === 0 && <EmptyNote action={{ label: '판매 등록하기', to: '/sell' }}>아직 판매된 매물이 없습니다.</EmptyNote>}
      {!!sold?.length && <ul className="grid gap-4">{sold.map((order) => <li key={order.id} className="grid gap-2 rounded-lg border border-line bg-surface p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><h2 className="truncate text-base font-bold">{order.listing.performanceTitle}</h2><p className="mt-1 text-xs text-ink-secondary">{sessionAt(order.listing.sessionStartsAt)} · {order.listing.seatGrade} · {order.quantity}매</p></div>
          <span className="shrink-0 rounded-pill bg-green-soft px-2 py-1 text-xs font-bold text-brand-green">{order.status === 'CONFIRMED' ? '거래 완료' : '판매 완료'}</span>
        </div>
        <div className="flex items-end justify-between"><span className="text-xs text-ink-secondary">정산 {order.settlementState ? settlementLabels[order.settlementState] ?? order.settlementState : '대기'}</span><strong className="text-lg font-bold">{won(order.totalAmount)}</strong></div>
        <Link className={buttonClass('secondary')} to={`/trade/${order.id}`}>거래 상세</Link>
      </li>)}</ul>}
    </>}
    {view !== 'sold' && loading && <LoadingState />}
    {!!error && <ErrorState error={error} action={<Button onClick={() => page ? void loadMore() : setRetry((value) => value + 1)}>다시 불러오기</Button>} />}
    {view !== 'sold' && !loading && page?.items.length === 0 && <EmptyNote action={{ label: '판매 등록하기', to: '/sell' }}>{view === 'hidden' ? '숨긴 매물이 없습니다.' : '이 조건에 맞는 매물이 없습니다.'}</EmptyNote>}
    {view !== 'sold' && page && <ul className="grid gap-4">{page.items.map((item) => <li key={item.listingId} className="grid gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
      <div className="flex flex-wrap gap-2 text-xs font-bold"><span className="rounded-sm bg-soft px-2 py-1">{item.type === 'DUTCH' ? '자동인하' : '일반 판매'}</span>{/* 숨김과 `판매 가능`을 나란히 달면 읽는 사람에게는 모순이다. 숨긴 매물의 상태는
          "숨김" 하나로 충분하고, 되살릴 수 있는지는 아래 `다시 판매하기`가 말한다. */}
        {item.deletedAt ? <span className="rounded-sm bg-orange-soft px-2 py-1">숨김</span> : <span className="rounded-sm bg-green-soft px-2 py-1">{states[item.status]}</span>}</div>
      <div><h2 className="text-base font-bold">{item.performanceTitle}</h2><p className="mt-1 text-sm text-ink-secondary">{sessionAt(item.sessionStartsAt)} · {item.seatGrade} · {item.quantity}매</p><p className="mt-2 text-lg font-bold">{won(item.currentUnitPrice)} <span className="text-xs font-normal text-ink-secondary">/ 1매</span>{/* 최저가에 닿으면 현재가와 같은 값이라 적지 않는다 — 아래 `최저가 도달` 한 줄로 충분하다. */}
          {item.dutch?.nextDropAt != null && <span className="text-xs font-normal text-ink-secondary"> · 최저 {won(item.dutch.floorPrice)}</span>}</p>
        {item.dutch && <p className="mt-1 text-[11.5px] font-semibold leading-tight text-green-deep tabular-nums">{dropLine(item.dutch, serverNow)}</p>}
        {/* 예약은 시한부다. `예약 중`만 보이면 판매자는 언제 풀리는지 알 수 없다. */}
        {item.status === 'RESERVED' && item.reservedUntil && <p className="mt-1 text-xs text-ink-secondary">{sessionAt(item.reservedUntil)}까지 예약돼 있어요</p>}</div>
      {/* 받은 제안은 수정·숨기기·삭제와 나란히 둘 수 없다. 그건 이 매물에 무슨 일이
          일어났다는 <b>알림</b>이지 매물을 손보는 동작이 아니고, 무엇보다 있을 때만 생기는
          버튼을 같은 줄에 끼우면 그 줄이 네 칸이 되면서 삭제가 다음 줄로 밀린다 —
          제안이 온 매물만 삭제 위치가 달라진다. 한 줄 위로 올려 자리를 고정한다. */}
      {!item.deletedAt && !!offerCounts[item.listingId] && <Link className="flex min-h-11 items-center justify-between gap-2 rounded-md border border-green-line bg-green-soft px-4 text-sm font-bold text-brand-green" to={`/tickets/${item.listingId}/offers?role=SELLER`}>
        <span>받은 가격제안 {offerCounts[item.listingId]}건</span><span aria-hidden="true">›</span>
      </Link>}
      <div className="flex flex-wrap gap-2">
        {!item.deletedAt && <Link className={buttonClass('secondary')} to={`/sell/${item.listingId}/edit`}>{item.status === 'AVAILABLE' ? '수정' : '설명 수정'}</Link>}
        {!item.deletedAt && item.status === 'AVAILABLE' && <Button variant="secondary" onClick={() => { setActionError(null); setConfirmation({ item, action: 'hide' }) }}>숨기기</Button>}
        {item.status === 'AVAILABLE' && <Button variant="danger" onClick={() => { setActionError(null); setConfirmation({ item, action: 'remove' }) }}>삭제</Button>}
        {(item.deletedAt || item.status === 'SUSPENDED_BY_POLICY') && <Button variant="accent" disabled={Date.parse(item.sessionStartsAt) <= Date.parse(page.pricedAt)} onClick={() => { setActionError(null); setConfirmation({ item, action: 'reactivate' }) }}>다시 판매하기</Button>}
      </div>
      {(item.deletedAt || item.status === 'SUSPENDED_BY_POLICY') && Date.parse(item.sessionStartsAt) <= Date.parse(page.pricedAt) && <p className="text-xs text-ink-secondary">공연이 시작되어 다시 판매할 수 없습니다.</p>}
    </li>)}</ul>}
    {view !== 'sold' && page?.nextCursor && <Button variant="secondary" busy={more} onClick={() => void loadMore()}>매물 더 보기</Button>}
    {view !== 'sold' && page && <p className="text-xs text-ink-secondary">마지막 페이지 가격 조회 시각: {seoulInput(page.pricedAt).replace('T', ' ')} (한국 시간)</p>}
    <Modal open={!!confirmation} onClose={() => { if (!busy) setConfirmation(null) }} title={confirmation ? actionLabels[confirmation.action] : '매물 관리'}>
      <p className="mb-3 font-bold">{confirmation?.item.performanceTitle}</p>
      <p className="mb-4 text-sm">{confirmation?.action === 'remove' ? '삭제한 매물은 복구할 수 없으며 내 매물 목록에서도 사라집니다. 잠시 내리는 것이라면 숨기기를 쓰세요.' : confirmation?.action === 'hide' ? '공개 목록에서 숨깁니다. 공연 시작 전에는 다시 판매할 수 있습니다.' : '다시 공개하면 자동구매 조건과 매칭되어 바로 거래될 수 있습니다.'}</p>
      {!!actionError && <ErrorState error={actionError} action={actionError instanceof ApiError && actionError.status === 409 ? <Button onClick={() => { setConfirmation(null); setRetry((value) => value + 1) }}>최신 목록 다시 불러오기</Button> : undefined} />}
      <div className="mt-4 flex gap-2"><Button variant="secondary" disabled={busy} onClick={() => setConfirmation(null)}>취소</Button><Button variant={confirmation?.action === 'remove' ? 'danger' : 'primary'} busy={busy} disabled={actionError instanceof ApiError && actionError.status === 409} onClick={() => void act()}>{confirmation ? actionLabels[confirmation.action] : '확인'}</Button></div>
    </Modal>
  </div>
}
