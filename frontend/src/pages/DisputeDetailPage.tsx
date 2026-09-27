import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router'
import type { Dispute } from '../api'
import { useAuth } from '../auth/AuthProvider'
import Button from '../features/common/Button'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import { cardClass } from '../features/my/ui'
import { recordAt } from '../features/common/datetime'
import { disputeToken, loadDispute, loadEvidence } from '../features/disputes/workspace'

const reasons: Record<string, string> = {
  TICKET_NOT_DELIVERED: '기한 내 티켓 미전달', TICKET_INFO_MISMATCH: '티켓 정보 불일치',
  FALSE_ADJACENCY: '허위 연석', UNUSABLE_OR_DUPLICATE_TICKET: '입장 불가·중복 티켓',
  FALSE_FACE_VALUE: '정가 허위', OTHER: '기타 분쟁 사유',
}

const EVIDENCE_URL_TTL_MS = 60_000

export default function DisputeDetailPage() {
  const { disputeId } = useParams()
  const { token: authToken } = useAuth()
  const location = useLocation()
  const token = disputeToken(authToken)
  const id = disputeId && /^[1-9]\d*$/.test(disputeId) ? Number(disputeId) : null
  const [data, setData] = useState<Dispute | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [loading, setLoading] = useState(true)
  const fetchDetail = useCallback(async () => {
    if (!token || !id) return
    try { setData(await loadDispute(token, id)) } catch (cause) { setError(cause) } finally { setLoading(false) }
  }, [id, token])
  useEffect(() => {
    if (!token || !id) return
    let active = true
    loadDispute(token, id)
      .then(item => { if (active) setData(item) })
      .catch(cause => { if (active) setError(cause) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, token])
  if (!id) return <Navigate to="/my/purchases" replace />
  if (!token) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />

  const openEvidence = async (evidenceId: number, name: string) => {
    try {
      const blob = await loadEvidence(token, id, evidenceId)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click()
      // 곧바로 해제하지 않는다. 일부 안드로이드 브라우저는 `click()`이 돌아온 뒤에야 다운로드를
      // 시작해, 0ms 뒤 해제하면 받을 파일이 이미 사라져 실패했다. blob은 이미 메모리에 있으므로 1분이면 넉넉하다.
      window.setTimeout(() => URL.revokeObjectURL(url), EVIDENCE_URL_TTL_MS)
    } catch (cause) { setError(cause) }
  }
  return <div className="grid w-full gap-4">
    <h1 className="sr-only">문제 신고 상세</h1>
    {loading && <LoadingState message="문제 신고 내용을 불러오는 중이에요." />}
    {!!error && <ErrorState error={error} action={<Button variant="secondary" onClick={() => { setError(null); void fetchDetail() }}>다시 조회</Button>} />}
    {data && <>
      <Link to="/my/disputes" className="text-sm font-semibold text-brand-green">‹ 분쟁 심사 내역</Link>
      <section className={`${cardClass} grid gap-3`}>
        <div className="flex items-center justify-between gap-3"><h2 className="font-bold">{reasons[data.reason]}</h2><span className={`rounded-pill px-3 py-1 text-xs font-bold ${data.status === 'OPEN' ? 'bg-orange-soft text-ink' : 'bg-green-soft text-brand-green'}`}>{data.status === 'OPEN' ? '검토 중' : '처리 완료'}</span></div>
        <p className="whitespace-pre-wrap text-sm text-ink">{data.description}</p>
        <p className="text-xs text-ink-secondary">접수 {recordAt(data.createdAt)}</p>
      </section>
      <section className={`${cardClass} flex items-center justify-between gap-3`}><div><h2 className="font-bold">관련 거래</h2><p className="mt-1 text-sm text-ink-secondary">주문 {data.orderId} · {data.order.totalAmount?.toLocaleString('ko-KR') ?? 0}원</p></div><Link to={`/trade/${data.orderId}`} className="shrink-0 text-sm font-bold text-brand-green">거래 보기 ›</Link></section>
      <section className={`${cardClass} grid gap-3`}><h2 className="font-bold">처리 결과</h2>
        <p className="text-sm">{data.status === 'OPEN' ? '관리자가 증빙과 거래 채팅을 확인하고 있습니다. 처리 기한은 정해져 있지 않으며, 결과 전까지 정산과 환불이 보류됩니다.' : data.resolution === 'BUYER_WON' ? '환불 승인 — 전액 환불 절차가 진행됩니다.' : '환불 거절 — 판매자 정산 절차가 진행됩니다.'}</p>
      </section>
      <section className={`${cardClass} grid gap-3`}><h2 className="font-bold">제출 증빙 ({data.evidence.length})</h2>
        {data.evidence.length === 0 ? <p className="text-sm text-ink-secondary">제출된 증빙이 없습니다.</p> : <ul className="grid gap-2">{data.evidence.map(item => <li key={item.id} className="flex items-center justify-between gap-3"><span className="min-w-0 break-all text-sm">{item.originalName} · {(item.size / 1024 / 1024).toFixed(1)}MB</span><Button variant="secondary" onClick={() => void openEvidence(item.id, item.originalName)}>보호된 파일 받기</Button></li>)}</ul>}
      </section>
    </>}
  </div>
}
