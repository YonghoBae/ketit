import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router'
import { ApiError, createIdempotencyKey, type Order, type Page } from '../../api'
import { useAuth } from '../../auth/AuthProvider'
import Button from '../common/Button'
import Modal from '../common/Modal'
import { LoadingState } from '../common/AsyncState'
import { EmptyNote } from '../my/ui'
import { recordAt } from '../common/datetime'
import { limitText } from '../common/textLength'
import { adminDisputeApi, reasonLabels, type AdminDispute, type AdminDisputeApi, type QueueItem, type Resolution, type Status } from './api'
import Evidence from './Evidence'
import ChatHistory from './ChatHistory'
import RelatedUser from './RelatedUser'
import { AdminError, panel } from './shared'

type Props = { api: AdminDisputeApi; token: string; base: string }

export function AdminGate({ children }: { children: React.ReactNode }) {
  const { token, role, loading } = useAuth()
  const location = useLocation()
  if (loading) return <LoadingState />
  if (!token) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (role !== 'ADMIN') return <AdminError error={new ApiError(403, 'FORBIDDEN', '관리자만 접근할 수 있습니다.')} />
  return children
}

export default function AdminDisputesRoute() {
  const { token } = useAuth()
  return <AdminGate><AdminDisputesView api={adminDisputeApi} token={token ?? ''} base="/admin/disputes" /></AdminGate>
}

export function AdminDisputesView(props: Props) {
  const { disputeId } = useParams()
  const [params] = useSearchParams()
  if (disputeId) {
    const id = Number(disputeId)
    if (!/^[1-9]\d*$/.test(disputeId) || !Number.isSafeInteger(id)) return <AdminError error={new ApiError(404, 'DISPUTE_NOT_FOUND', '분쟁을 찾을 수 없습니다.')} />
    return <Detail key={`${props.token}-${id}`} {...props} id={id} />
  }
  const status = params.get('status') ?? 'OPEN'
  if (status !== 'OPEN' && status !== 'RESOLVED') return <AdminError error={new ApiError(422, 'VALIDATION_FAILED', '허용되지 않은 상태입니다.')} />
  return <Queue key={`${props.token}-${status}-${params.get('cursor') ?? ''}`} {...props} status={status} cursor={params.get('cursor') ?? undefined} />
}

function Queue({ api, token, base, status, cursor }: Props & { status: Status; cursor?: string }) {
  const [, setParams] = useSearchParams()
  const [page, setPage] = useState<Page<QueueItem> | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [revision, revise] = useState(0)
  useEffect(() => {
    let active = true
    api.list(token, status, cursor).then(p => { if (active) setPage(p) }).catch(e => { if (active) setError(e) })
    return () => { active = false }
  }, [api, token, status, cursor, revision])
  const refresh = () => { setPage(null); setError(null); revise(n => n + 1) }
  return <div className="grid w-full gap-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
    <h1 className="sr-only">관리자 분쟁 심사</h1>
    <p className="text-sm text-ink-secondary">오래 기다린 분쟁부터 표시합니다. 자동 판정이나 처리 기한은 없습니다.</p>
    <div className="flex flex-wrap items-center gap-3"><label>분쟁 상태 <select className="rounded-md border border-line bg-surface p-3" value={status} onChange={e => setParams({ status: e.target.value })}><option value="OPEN">심사 대기</option><option value="RESOLVED">판정 완료</option></select></label><Button variant="secondary" onClick={refresh}>목록 새로고침</Button></div>
    {error ? <AdminError error={error} retry={refresh} /> : !page ? <LoadingState /> : page.items.length === 0 ? <EmptyNote>해당 상태의 분쟁이 없습니다.</EmptyNote> : <ul className="grid gap-3">{page.items.filter((item, index, all) => all.findIndex(i => i.disputeId === item.disputeId) === index).map(item => <li key={item.disputeId} className={panel}>
      <Link className="block break-all font-bold underline" to={`${base}/${item.disputeId}`}>분쟁 {item.disputeId} · 주문 {item.orderId}</Link>
      <p className="mt-2 text-sm">{reasonLabels[item.reason]} · {item.status === 'OPEN' ? '심사 대기' : '판정 완료'}</p>
      <p className="break-all text-sm">구매자 {item.buyerId} · 판매자 {item.sellerId}</p>
      <p className="text-xs text-ink-secondary">접수 {recordAt(item.createdAt)}</p>
    </li>)}</ul>}
    <div className="flex flex-wrap gap-3">{cursor && <Button variant="secondary" onClick={() => setParams({ status })}>첫 페이지</Button>}{page?.hasNext && page.nextCursor && <Button onClick={() => setParams({ status, cursor: page.nextCursor! })}>다음 페이지</Button>}</div>
  </div>
}

function Detail({ api, token, base, id }: Props & { id: number }) {
  const [data, setData] = useState<AdminDispute | null>(null)
  const [order, setOrder] = useState<Order | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [revision, revise] = useState(0)
  const [resolution, setResolution] = useState<Resolution | null>(null)
  const [note, setNote] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  const lock = useRef(false)
  const live = useRef(true)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])
  useEffect(() => {
    let active = true
    api.detail(token, id).then(async d => {
      const o = await api.order(token, d.orderId)
      if (active) { setData(d); setOrder(o) }
    }).catch(e => { if (active) setError(e) })
    return () => { active = false }
  }, [api, token, id, revision])
  const refresh = () => { setData(null); setOrder(null); setError(null); revise(n => n + 1) }
  async function decide() {
    if (lock.current || !data || !resolution) return
    lock.current = true; setPending(true)
    try {
      const result = await api.resolve(token, id, { version: data.version, orderVersion: data.orderVersion, resolution, note: note.trim() }, createIdempotencyKey())
      if (!live.current) return
      if (result.disputeId !== id || result.status !== 'RESOLVED' || result.resolution !== resolution) throw new Error('판정 결과를 확인할 수 없습니다.')
      setNotice('판정 요청이 처리되었습니다. 최신 분쟁·주문·회원 상태를 다시 조회합니다.')
      setNote(''); setResolution(null); refresh()
    } catch (e) {
      if (!live.current) return
      setResolution(null)
      setNotice(e instanceof ApiError && e.status === 409
        ? '최신 상태가 변경되었습니다. 다시 조회한 내용을 확인하고 필요한 경우 다시 판정해주세요.'
        : '판정 결과를 확인하지 못했습니다. 자동 재전송하지 않았습니다. 최신 상태를 확인한 후 다시 판단해주세요.')
      refresh()
      // Keep the mutation error visible while the authoritative detail is reloaded.
      setMutationError(e)
    } finally { lock.current = false; if (live.current) setPending(false) }
  }
  const [mutationError, setMutationError] = useState<unknown>(null)
  const canDecide = data?.status === 'OPEN' && data.order.status === 'DISPUTED' && order?.status === 'DISPUTED' && !pending
  return <div className="grid w-full gap-4 break-words pb-[max(2rem,env(safe-area-inset-bottom))]">
    <Link to={base} className="underline">분쟁 목록으로</Link>
    <h1 className="sr-only">분쟁 {id} 심사</h1>
    {notice && <p role="status" className="rounded-md bg-orange-soft p-4 text-sm">{notice}</p>}
    {!!mutationError && <AdminError error={mutationError} />}
    {error ? <AdminError error={error} retry={refresh} /> : !data || !order ? <LoadingState /> : <>
      <section className={panel}><h2 className="font-bold">{reasonLabels[data.reason]}</h2><p className="mt-3 whitespace-pre-wrap break-all">{data.description}</p><p className="mt-3 text-sm">분쟁 상태: {data.status} · {data.resolution === 'BUYER_WON' ? '전액 환불 승인' : data.resolution === 'SELLER_WON' ? '환불 거절' : '심사 대기'}</p><p className="text-sm">접수 {recordAt(data.createdAt)}</p>{data.resolvedAt && <p className="text-sm">처리 {recordAt(data.resolvedAt)} · 관리자 {data.resolvedBy}</p>}{data.resolutionNote && <p className="mt-3 whitespace-pre-wrap rounded-md bg-soft p-3 text-sm">판정 메모: {data.resolutionNote}</p>}</section>
      <section className={panel}><h2 className="break-all font-bold">주문 {order.id}</h2><p>주문 상태: {order.status}</p><p>총 결제 금액: {order.totalAmount.toLocaleString()}원</p><p>{order.quantity}매 · 장당 {order.unitPrice.toLocaleString()}원</p><p className="text-xs text-ink-secondary">version {data.version} · orderVersion {data.orderVersion}</p></section>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2"><RelatedUser key={`buyer-${revision}`} api={api} token={token} id={order.buyerId} title="구매자" /><RelatedUser key={`seller-${revision}`} api={api} token={token} id={order.sellerId} title="판매자" /></div>
      <section className={panel}><h2 className="mb-3 font-bold">제출 증빙</h2>{data.evidence.length ? <ul className="grid gap-3">{data.evidence.map(item => <Evidence key={item.id} api={api} token={token} disputeId={id} item={item} />)}</ul> : <EmptyNote>제출된 증빙이 없습니다.</EmptyNote>}</section>
      <ChatHistory api={api} token={token} disputeId={id} />
      <section className={`${panel} grid gap-3`}><h2 className="font-bold">관리자 판정</h2><p className="text-sm text-ink-secondary">전액 환불 승인 또는 거절만 가능합니다. 판정은 되돌릴 수 없습니다.</p>
        <div className="flex flex-wrap gap-3"><Button disabled={!canDecide} onClick={() => { setMutationError(null); setResolution('BUYER_WON') }}>전액 환불 승인</Button><Button variant="secondary" disabled={!canDecide} onClick={() => { setMutationError(null); setResolution('SELLER_WON') }}>환불 거절</Button><Button variant="secondary" disabled={pending} onClick={refresh}>최신 상태 조회</Button></div>
      </section>
    </>}
    <Modal open={!!resolution} onClose={() => { if (!lock.current) setResolution(null) }} title={resolution === 'BUYER_WON' ? '전액 환불 승인 확인' : '환불 거절 확인'}>
      <p className="break-all">분쟁 {id} · 주문 {data?.orderId}</p><p className="my-3">{resolution === 'BUYER_WON' ? '전액 환불 절차를 시작합니다.' : '환불을 거절하고 판매자 정산 절차로 진행합니다.'} 판정 후 되돌릴 수 없습니다.</p>
      <label className="grid gap-2 text-sm">판정 메모 (선택)<textarea value={note} maxLength={500} disabled={pending} onChange={e => setNote(limitText(e.target.value, 500))} className="min-h-24 w-full rounded-md border border-line p-3" /></label><p className="my-2 text-xs text-ink-secondary">판정 근거는 관리자 기록으로 저장되며 당사자에게는 공개되지 않습니다.</p>
      <Button busy={pending} onClick={() => void decide()}>{pending ? '판정 처리 중' : '판정 확정'}</Button>
    </Modal>
  </div>
}
