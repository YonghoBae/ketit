import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { ApiError, type ListingStatus, type OwnedListing, type OwnedListingPage } from '../api'
import { useAuth } from '../auth/AuthProvider'
import { USE_MOCK_API } from '../config/runtime'
import { won } from '../data/mockData'
import Button from '../features/common/Button'
import Modal from '../features/common/Modal'
import { buttonClass } from '../features/common/buttonStyles'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import { EmptyNote } from '../features/my/ui'
import { seoulInput } from '../features/sell/listingForm'
import { listingWorkspace } from '../features/sell/workspace'

const states: Record<ListingStatus, string> = { AVAILABLE: '판매 가능', RESERVED: '예약 중', PAYMENT_PENDING: '결제 중', SOLD: '판매 완료', SUSPENDED_BY_POLICY: '판매 정지' }
type Action = 'hide' | 'remove' | 'reactivate'
const actionLabels = { hide: '숨기기', remove: '영구 삭제', reactivate: '다시 판매하기' }
export default function MyListingsPage() {
  const { token } = useAuth()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const requestedStatus = params.get('status')
  const status = requestedStatus && Object.hasOwn(states, requestedStatus) ? requestedStatus as ListingStatus : undefined
  const deleted = params.get('deleted') === 'true' ? true : params.get('deleted') === 'false' ? false : undefined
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
  return <div className="mx-auto grid max-w-[760px] gap-5">
    <div className="flex items-center justify-between gap-3"><h1 className="text-2xl font-extrabold">내 매물 관리</h1><Link className={buttonClass()} to="/sell">판매 등록</Link></div>
    {USE_MOCK_API && <p className="rounded-md bg-soft p-3 text-sm">미리보기 모드입니다. 예시 매물로 동작하며 새로고침하면 초기화됩니다.</p>}
    {notice && <p role="status" className="rounded-md bg-green-soft p-3 text-sm">{notice}</p>}
    <div className="grid grid-cols-2 gap-3">
      <label className="grid gap-2 text-sm font-bold">매물 상태<select className="min-h-12 rounded-md border border-line bg-surface px-3" value={status ?? ''} onChange={(event) => changeFilter('status', event.target.value)}><option value="">전체 상태</option>{Object.entries(states).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="grid gap-2 text-sm font-bold">공개 여부<select className="min-h-12 rounded-md border border-line bg-surface px-3" value={deleted === undefined ? '' : String(deleted)} onChange={(event) => changeFilter('deleted', event.target.value)}><option value="">전체</option><option value="false">숨기지 않은 매물</option><option value="true">숨긴 매물</option></select></label>
    </div>
    {loading && <LoadingState />}
    {!!error && <ErrorState error={error} action={<Button onClick={() => page ? void loadMore() : setRetry((value) => value + 1)}>다시 불러오기</Button>} />}
    {!loading && page?.items.length === 0 && <EmptyNote action={{ label: '판매 등록하기', to: '/sell' }}>이 조건에 맞는 매물이 없습니다.</EmptyNote>}
    {page && <ul className="grid gap-4">{page.items.map((item) => <li key={item.listingId} className="grid gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
      <div className="flex flex-wrap gap-2 text-xs font-bold"><span className="rounded-sm bg-soft px-2 py-1">{item.type === 'DUTCH' ? '더치옥션' : '일반 판매'}</span><span className="rounded-sm bg-green-soft px-2 py-1">{states[item.status]}</span>{item.deletedAt && <span className="rounded-sm bg-orange-soft px-2 py-1">숨김</span>}</div>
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
    {page?.nextCursor && <Button variant="secondary" busy={more} onClick={() => void loadMore()}>매물 더 보기</Button>}
    {page && <p className="text-xs text-ink-secondary">마지막 페이지 가격 조회 시각: {seoulInput(page.pricedAt).replace('T', ' ')} (한국 시간)</p>}
    <Modal open={!!confirmation} onClose={() => { if (!busy) setConfirmation(null) }} title={confirmation ? actionLabels[confirmation.action] : '매물 관리'}>
      <p className="mb-3 font-bold">{confirmation?.item.performanceTitle}</p>
      <p className="mb-4 text-sm">{confirmation?.action === 'remove' ? '영구 삭제한 매물은 복구할 수 없으며 내 매물 목록에서도 사라집니다.' : confirmation?.action === 'hide' ? '공개 목록에서 숨깁니다. 공연 시작 전에는 다시 판매할 수 있습니다.' : '다시 공개하면 자동구매 조건과 매칭되어 바로 거래될 수 있습니다.'}</p>
      {!!actionError && <ErrorState error={actionError} action={actionError instanceof ApiError && actionError.status === 409 ? <Button onClick={() => { setConfirmation(null); setRetry((value) => value + 1) }}>최신 목록 다시 불러오기</Button> : undefined} />}
      <div className="mt-4 flex gap-2"><Button variant="secondary" disabled={busy} onClick={() => setConfirmation(null)}>취소</Button><Button busy={busy} disabled={actionError instanceof ApiError && actionError.status === 409} onClick={() => void act()}>확인</Button></div>
    </Modal>
  </div>
}
