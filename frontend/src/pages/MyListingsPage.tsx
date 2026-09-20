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
import { seoulInput } from '../features/sell/listingForm'
import { listingWorkspace } from '../features/sell/workspace'

const states: Record<ListingStatus, string> = { AVAILABLE: '판매 가능', RESERVED: '예약 중', PAYMENT_PENDING: '결제 중', SOLD: '판매 완료', SUSPENDED_BY_POLICY: '판매 정지' }
type Action = 'hide' | 'remove' | 'reactivate'
const actionLabels = { hide: '숨기기', remove: '영구 삭제', reactivate: '다시 판매하기' }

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
  useEffect(() => {
    const generation = ++request.current
    // Filter changes start a new server cursor sequence; discard the old page.
    // eslint-disable-next-line react/set-state-in-effect
    setLoading(true); setError(null); setPage(null); setMore(false)
    if (!token) { setError(new Error('로그인이 필요합니다.')); setLoading(false); return }
    listingWorkspace.mine(token, { status, deleted, limit: 20 }).then((result) => {
      if (generation === request.current) setPage(result)
    }).catch((cause) => { if (generation === request.current) setError(cause) }).finally(() => { if (generation === request.current) setLoading(false) })
    const invalidate = () => { request.current++ }; return invalidate
  }, [token, status, deleted, retry])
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
    {view === 'selling' && <label className="grid gap-2 text-sm font-bold">매물 상태<select className="min-h-12 rounded-md border border-line bg-surface px-3" value={status ?? ''} onChange={(event) => changeFilter('status', event.target.value)}><option value="">전체 상태</option>{Object.entries(states).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
    {view === 'sold' && <>
      {sold === null && !error && <LoadingState />}
      {sold?.length === 0 && <EmptyNote action={{ label: '판매 등록하기', to: '/sell' }}>아직 판매된 매물이 없습니다.</EmptyNote>}
      {!!sold?.length && <ul className="grid gap-4">{sold.map((order) => <li key={order.id} className="grid gap-2 rounded-lg border border-line bg-surface p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><h2 className="truncate text-base font-bold">{order.listing.performanceTitle}</h2><p className="mt-1 text-xs text-ink-secondary">{seoulInput(order.listing.sessionStartsAt).replace('T', ' ')} · {order.listing.seatGrade} · {order.quantity}매</p></div>
          <span className="shrink-0 rounded-pill bg-green-soft px-2 py-1 text-xs font-bold text-brand-green">{order.status === 'CONFIRMED' ? '거래 완료' : '판매 완료'}</span>
        </div>
        <div className="flex items-end justify-between"><span className="text-xs text-ink-secondary">정산 {order.settlementState ?? '대기'}</span><strong className="text-lg font-bold">{won(order.totalAmount)}</strong></div>
        <Link className={buttonClass('secondary')} to={`/trade/${order.id}`}>거래 상세</Link>
      </li>)}</ul>}
    </>}
    {view !== 'sold' && loading && <LoadingState />}
    {!!error && <ErrorState error={error} action={<Button onClick={() => page ? void loadMore() : setRetry((value) => value + 1)}>다시 불러오기</Button>} />}
    {view !== 'sold' && !loading && page?.items.length === 0 && <EmptyNote action={{ label: '판매 등록하기', to: '/sell' }}>{view === 'hidden' ? '숨긴 매물이 없습니다.' : '이 조건에 맞는 매물이 없습니다.'}</EmptyNote>}
    {view !== 'sold' && page && <ul className="grid gap-4">{page.items.map((item) => <li key={item.listingId} className="grid gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
      <div className="flex flex-wrap gap-2 text-xs font-bold"><span className="rounded-sm bg-soft px-2 py-1">{item.type === 'DUTCH' ? '자동인하' : '일반 판매'}</span><span className="rounded-sm bg-green-soft px-2 py-1">{states[item.status]}</span>{item.deletedAt && <span className="rounded-sm bg-orange-soft px-2 py-1">숨김</span>}</div>
      <div><h2 className="text-base font-bold">{item.performanceTitle}</h2><p className="mt-1 text-sm text-ink-secondary">{seoulInput(item.sessionStartsAt).replace('T', ' ')} · {item.seatGrade} · {item.quantity}매</p><p className="mt-2 text-lg font-bold">{won(item.currentUnitPrice)} <span className="text-xs font-normal text-ink-secondary">/ 1매</span></p></div>
      <div className="flex flex-wrap gap-2">
        {!item.deletedAt && <Link className={buttonClass('secondary')} to={`/tickets/${item.listingId}/offers?role=SELLER`}>받은 가격제안</Link>}
        {!item.deletedAt && <Link className={buttonClass('secondary')} to={`/sell/${item.listingId}/edit`}>{item.status === 'AVAILABLE' ? '수정' : '설명 수정'}</Link>}
        {!item.deletedAt && item.status === 'AVAILABLE' && <Button variant="secondary" onClick={() => { setActionError(null); setConfirmation({ item, action: 'hide' }) }}>숨기기</Button>}
        {item.status === 'AVAILABLE' && <Button variant="secondary" onClick={() => { setActionError(null); setConfirmation({ item, action: 'remove' }) }}>영구 삭제</Button>}
        {(item.deletedAt || item.status === 'SUSPENDED_BY_POLICY') && <Button variant="accent" disabled={Date.parse(item.sessionStartsAt) <= Date.parse(page.pricedAt)} onClick={() => { setActionError(null); setConfirmation({ item, action: 'reactivate' }) }}>다시 판매하기</Button>}
      </div>
      {(item.deletedAt || item.status === 'SUSPENDED_BY_POLICY') && Date.parse(item.sessionStartsAt) <= Date.parse(page.pricedAt) && <p className="text-xs text-ink-secondary">공연이 시작되어 다시 판매할 수 없습니다.</p>}
    </li>)}</ul>}
    {view !== 'sold' && page?.nextCursor && <Button variant="secondary" busy={more} onClick={() => void loadMore()}>매물 더 보기</Button>}
    {view !== 'sold' && page && <p className="text-xs text-ink-secondary">마지막 페이지 가격 조회 시각: {seoulInput(page.pricedAt).replace('T', ' ')} (한국 시간)</p>}
    <Modal open={!!confirmation} onClose={() => { if (!busy) setConfirmation(null) }} title={confirmation ? actionLabels[confirmation.action] : '매물 관리'}>
      <p className="mb-3 font-bold">{confirmation?.item.performanceTitle}</p>
      <p className="mb-4 text-sm">{confirmation?.action === 'remove' ? '영구 삭제한 매물은 복구할 수 없으며 내 매물 목록에서도 사라집니다.' : confirmation?.action === 'hide' ? '공개 목록에서 숨깁니다. 공연 시작 전에는 다시 판매할 수 있습니다.' : '다시 공개하면 자동구매 조건과 매칭되어 바로 거래될 수 있습니다.'}</p>
      {!!actionError && <ErrorState error={actionError} action={actionError instanceof ApiError && actionError.status === 409 ? <Button onClick={() => { setConfirmation(null); setRetry((value) => value + 1) }}>최신 목록 다시 불러오기</Button> : undefined} />}
      <div className="mt-4 flex gap-2"><Button variant="secondary" disabled={busy} onClick={() => setConfirmation(null)}>취소</Button><Button busy={busy} disabled={actionError instanceof ApiError && actionError.status === 409} onClick={() => void act()}>확인</Button></div>
    </Modal>
  </div>
}
