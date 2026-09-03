import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { ApiError } from '../../api/client'
import { USE_MOCK_API } from '../../config/runtime'
import { pointsWorkspace } from '../../features/points/workspace'
import { useProfileResource } from '../../features/profile/useProfileResource'
import { LoadingState, ErrorState } from '../../features/common/AsyncState'
import Button from '../../features/common/Button'
import { cardClass, EmptyNote } from '../../features/my/ui'

const reasons = { PENALTY_COMPENSATION: '판매 취소 보상 적립', PURCHASE_REDEMPTION: '구매 사용', REDEMPTION_REVERSED: '환불 사용분 복원' }
export default function PointsPage() {
  const { token } = useAuth()
  return <PointHistory key={token ?? 'anonymous'} token={token} />
}
function PointHistory({ token }: { token: string | null }) {
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined])
  const [revision, setRevision] = useState(0)
  const cursor = cursors[cursors.length - 1]
  const request = useCallback(async () => {
    if (!token) throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.')
    const [balance, page] = await Promise.all([pointsWorkspace.balance(token), pointsWorkspace.list(token, cursor)])
    if (page.hasNext && (!page.nextCursor || cursors.includes(page.nextCursor))) throw new ApiError(0, 'INVALID_RESPONSE', '페이지 정보를 확인할 수 없습니다.')
    return { balance, page }
  }, [token, cursor, cursors])
  const { data, loading, error, reload } = useProfileResource(`${token}:${cursor ?? ''}:${revision}`, request)
  const refresh = useCallback(() => { setCursors([undefined]); setRevision(value => value + 1) }, [])
  useEffect(() => {
    const visible = () => { if (document.visibilityState === 'visible') refresh() }
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', visible)
    return () => { window.removeEventListener('focus', refresh); window.removeEventListener('pageshow', refresh); document.removeEventListener('visibilitychange', visible) }
  }, [refresh])
  const status = error instanceof ApiError ? error.status : undefined
  return <div className="mx-auto grid w-full max-w-2xl gap-5 px-4 py-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-extrabold">포인트 내역</h1><Button variant="secondary" disabled={loading} onClick={refresh}>새로고침</Button></div>
    {USE_MOCK_API && <p className="rounded-md bg-soft p-3 text-sm">미리보기입니다. 예시 잔액과 내역이며 실제 결제·환불에 반영되지 않습니다.</p>}
    {loading && <LoadingState message="포인트를 불러오는 중이에요." />}
    {!!error && <ErrorState error={error} title={status === 403 ? '조회 권한이 없습니다.' : '포인트를 불러오지 못했어요.'} action={status === 401 ? <Link className="inline-flex min-h-11 items-center font-bold" to="/login" state={{ from: '/my/points' }}>다시 로그인</Link> : status === 403 ? <Link className="inline-flex min-h-11 items-center font-bold" to="/my">마이페이지로</Link> : <Button onClick={status === 400 || status === 422 ? refresh : () => void reload()}>{status === 400 || status === 422 ? '첫 페이지부터 다시 조회' : '다시 불러오기'}</Button>} />}
    {data && <>
      <section className={`${cardClass} grid gap-2`} aria-label="포인트 잔액"><h2 className="text-sm font-bold text-ink-secondary">보유 포인트</h2><p className="text-3xl font-extrabold tabular-nums">{data.balance.toLocaleString('ko-KR')} P</p><p className="text-sm text-ink-secondary">결제·취소 처리 완료 후 잔액과 내역에 반영됩니다.</p></section>
      <section aria-label="포인트 거래 내역" className="grid gap-3"><h2 className="text-base font-extrabold">최근 내역</h2>
        {!data.page.items.length && <EmptyNote>포인트 내역이 없습니다.</EmptyNote>}
        <ol className="grid gap-3">{data.page.items.map(item => <li key={item.id} className={`${cardClass} flex flex-wrap items-center justify-between gap-3`}>
          <div className="min-w-0"><h3 className="text-sm font-bold">{reasons[item.reason] ?? '포인트 변동'}</h3><time className="text-xs text-ink-secondary" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</time></div>
          <p className={`whitespace-nowrap text-lg font-bold tabular-nums ${item.amount > 0 ? 'text-green-deep' : 'text-ink'}`}>{item.amount > 0 ? '+' : ''}{item.amount.toLocaleString('ko-KR')} P</p>
        </li>)}</ol>
      </section>
    </>}
    <nav aria-label="포인트 페이지" className="flex flex-wrap items-center justify-between gap-3"><Button variant="secondary" disabled={loading || !!error || cursors.length === 1} onClick={() => setCursors(old => old.slice(0, -1))}>이전 페이지</Button><span role="status">{cursors.length}페이지</span><Button variant="secondary" disabled={loading || !data?.page.hasNext} onClick={() => { if (data?.page.nextCursor) setCursors(old => [...old, data.page.nextCursor!]) }}>다음 페이지</Button></nav>
  </div>
}
