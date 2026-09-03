import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { catalogApi } from '../api/catalog'
import { tradeApi, type AutomaticPurchase } from '../api/commerce'
import { useAuth } from '../auth/AuthProvider'
import Button from '../features/common/Button'
import { buttonClass } from '../features/common/buttonStyles'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import { EmptyNote } from '../features/my/ui'

const labels: Record<AutomaticPurchase['status'], string> = { ACTIVE: '매칭 대기', PAYMENT_PENDING: '결제 확인 중', DONE: '구매 완료', PAYMENT_FAILED: '결제 실패', PAYMENT_METHOD_INVALID: '결제수단 오류', CANCELLED: '취소됨', EXPIRED: '만료됨' }
const terminal = new Set<AutomaticPurchase['status']>(['PAYMENT_FAILED', 'PAYMENT_METHOD_INVALID', 'CANCELLED', 'EXPIRED'])
const won = (value: number) => `${value.toLocaleString('ko-KR')}원`

export default function ApiAgentListPage() {
  const { token } = useAuth()
  const location = useLocation()
  const [items, setItems] = useState<AutomaticPurchase[]>([])
  const [titles, setTitles] = useState<Record<number, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [notice, setNotice] = useState((location.state as { notice?: string } | null)?.notice ?? '')

  const load = useCallback(async () => {
    if (!token) return
    setLoading(true); setError(null)
    try {
      const page = await tradeApi.automaticPurchases(token)
      const ids = [...new Set(page.items.map((item) => item.performanceId))]
      const performances = await Promise.all(ids.map((id) => catalogApi.performance(id)))
      setItems(page.items); setTitles(Object.fromEntries(performances.map((item) => [item.id, item.title])))
    } catch (cause) { setError(cause) } finally { setLoading(false) }
  }, [token])
  // eslint-disable-next-line react/set-state-in-effect
  useEffect(() => { void load() }, [load])

  async function mutate(id: number, action: 'cancel' | 'extend' | 'recreate') {
    if (!token) return
    const item = items.find((candidate) => candidate.id === id)
    if (!item) return
    setBusyId(id); setError(null)
    try {
      if (action === 'cancel') await tradeApi.cancelAutomaticPurchase(token, id, item.version)
      // The expiry is intentionally based on the click time, not render time.
      // eslint-disable-next-line react/purity
      const nextExpiry = new Date(Date.now() + 60 * 60_000).toISOString()
      if (action === 'extend') await tradeApi.extendAutomaticPurchase(token, id, { version: item.version, expiresAt: nextExpiry })
      if (action === 'recreate') await tradeApi.recreateAutomaticPurchase(token, id, { expiresAt: nextExpiry })
      setNotice(action === 'cancel' ? '예약구매를 취소했습니다.' : action === 'extend' ? '만료 시각을 1시간 뒤로 연장했습니다.' : '같은 조건으로 예약구매를 다시 등록했습니다.')
      await load()
    } catch (cause) { setError(cause) } finally { setBusyId(null) }
  }

  return <div className="grid gap-5">
    <div className="flex items-start justify-between gap-3"><div><h1 className="text-2xl font-extrabold text-ink">예약구매 관리</h1><p className="mt-1 text-sm text-ink-secondary">등록 조건과 결제 진행 상태를 확인하세요.</p></div><Link className={buttonClass('primary')} to="/agents/new">새 예약구매</Link></div>
    {notice && <p role="status" className="rounded-md bg-green-soft p-3 text-sm font-semibold text-green-deep">{notice}</p>}
    {error !== null && <ErrorState error={error} action={<Button onClick={() => void load()}>다시 불러오기</Button>} />}
    {loading ? <LoadingState message="예약구매 목록을 불러오는 중이에요." /> : items.length === 0 ? <EmptyNote hint="원하는 공연과 가격 조건을 등록해 보세요.">등록된 예약구매가 없습니다</EmptyNote> : <div className="grid gap-4 sm:grid-cols-2">{items.map((item) => <article key={item.id} className="grid gap-3 rounded-md bg-surface p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div><h2 className="font-bold text-ink">{titles[item.performanceId] ?? `공연 #${item.performanceId}`}</h2><p className="mt-1 text-xs text-ink-secondary">{item.sessionId ? `회차 #${item.sessionId}` : '전체 회차'} · {item.quantity}매</p></div><span className="rounded-pill bg-soft px-2 py-1 text-xs font-bold">{labels[item.status]}</span></div><dl className="grid grid-cols-2 gap-2 text-sm"><div><dt className="text-xs text-ink-secondary">장당 상한</dt><dd className="font-bold">{won(item.maxUnitPrice)}</dd></div><div><dt className="text-xs text-ink-secondary">만료</dt><dd className="font-bold">{new Date(item.expiresAt).toLocaleString('ko-KR')}</dd></div></dl><div className="flex flex-wrap gap-2">{item.status === 'ACTIVE' && <><Button variant="secondary" disabled={busyId === item.id} onClick={() => void mutate(item.id, 'extend')}>1시간 연장</Button><Button variant="secondary" disabled={busyId === item.id} onClick={() => void mutate(item.id, 'cancel')}>예약구매 취소</Button></>}{terminal.has(item.status) && <Button disabled={busyId === item.id} onClick={() => void mutate(item.id, 'recreate')}>같은 조건으로 다시 등록</Button>}{item.status === 'PAYMENT_PENDING' && <p className="text-xs text-ink-secondary">결제 결과가 확정될 때까지 조건을 변경할 수 없습니다.</p>}{item.orderId && <Link className={buttonClass('secondary')} to={`/trade/${item.orderId}`}>주문 보기</Link>}</div></article>)}</div>}
    <p className="rounded-md bg-soft p-3 text-xs text-ink-secondary">일시정지는 제공하지 않습니다. 잠시 멈추려면 취소한 뒤 필요할 때 같은 조건으로 다시 등록하세요.</p>
  </div>
}
