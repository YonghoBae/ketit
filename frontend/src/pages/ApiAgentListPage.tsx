import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { catalogApi } from '../api/catalog'
import { ApiError, createIdempotencyKey } from '../api/client'
import { tradeApi, type AutomaticPurchase } from '../api/commerce'
import { useAuth } from '../auth/AuthProvider'
import Button from '../features/common/Button'
import { buttonClass } from '../features/common/buttonStyles'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import { cardClass } from '../features/my/ui'
import SwipeActionRow from '../features/common/SwipeActionRow'
import { recordAt } from '../features/common/datetime'

const labels: Record<AutomaticPurchase['status'], string> = { ACTIVE: '매칭 대기', PAYMENT_PENDING: '결제 확인 중', DONE: '구매 완료', PAYMENT_FAILED: '결제 실패', PAYMENT_METHOD_INVALID: '결제수단 오류', CANCELLED: '취소됨', EXPIRED: '만료됨' }
const terminal = new Set<AutomaticPurchase['status']>(['PAYMENT_FAILED', 'PAYMENT_METHOD_INVALID', 'CANCELLED', 'EXPIRED'])
/** 왜 끝났는지. 상태 배지만으로는 다음에 뭘 해야 하는지 알 수 없다. */
const endedBecause: Partial<Record<AutomaticPurchase['status'], string>> = {
  PAYMENT_FAILED: '결제가 승인되지 않아 이 매물을 놓쳤어요. 카드 상태를 확인한 뒤 다시 등록하세요.',
  PAYMENT_METHOD_INVALID: '연결된 카드를 쓸 수 없어요. 카드를 먼저 등록하거나 교체해야 다시 등록할 수 있어요.',
  EXPIRED: '만료 시각까지 조건에 맞는 매물이 없었어요.',
}
/**
 * PAYMENT_FAILED에는 원인이 둘 뭉쳐 있다 — 카드가 승인되지 않은 경우와, 승인은 됐는데
 * 주문을 만들지 못해 취소·환불된 경우(AP-PAY-008)다. 후자에게 "카드 상태를 확인하세요"는
 * 거짓이고 사용자가 할 수 있는 일도 없다. 결제의 노출 상태가 그 구별자다(trade-api.md §1.13).
 *
 * 두 값을 다 본다. 보상 직후에는 승인이 남아 있어 `PAID`이고, 카드 취소가 끝나야
 * `OFFSET_BY_REFUND`가 된다 — 그 사이 창에서도 카드 탓을 하면 안 된다.
 */
const compensated = new Set(['PAID', 'OFFSET_BY_REFUND'])
const reasonFor = (item: AutomaticPurchase) =>
  item.status === 'PAYMENT_FAILED' && compensated.has(item.payment?.state ?? '')
    ? '결제는 승인됐지만 주문을 만들지 못해 취소했어요. 결제하신 카드로 환불되며, 같은 조건으로 다시 등록할 수 있어요.'
    : endedBecause[item.status]
/**
 * 서버가 거절한 이유를 사용자의 다음 행동으로 옮긴다.
 *
 * <p>특히 재등록의 409 PAYMENT_METHOD_INVALID가 중요하다 — 카드가 해지·미확정이면 이 버튼은
 * 몇 번을 눌러도 실패한다(trade-api.md §recreate). 이유를 말해 주지 않으면 막다른 길이 된다.
 */
const errorMessages: Record<string, string> = {
  PAYMENT_METHOD_INVALID: '연결된 카드를 쓸 수 없습니다. 결제수단을 등록하거나 교체한 뒤 다시 시도해주세요.',
  AGENT_NOT_RECREATABLE: '아직 끝나지 않은 자동구매예요. 결과가 나온 뒤에 다시 등록할 수 있습니다.',
  VERSION_CONFLICT: '다른 곳에서 먼저 변경됐습니다. 최신 목록을 다시 불러왔어요.',
  IDEMPOTENCY_KEY_REUSED: '요청 내용이 변경되었습니다. 다시 시도해주세요.',
  IDEMPOTENCY_REQUEST_IN_PROGRESS: '이전 요청을 처리하고 있습니다. 잠시 후 다시 시도해주세요.',
}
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

  /** 재등록은 성공하거나 확정 거절될 때까지 본문과 멱등키를 함께 붙들고 있는다. */
  const recreateAttempt = useRef<{ id: number; body: { expiresAt: string }; key: string } | null>(null)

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
      if (action === 'recreate') {
        // 만료 시각이 클릭 시각 기준이라 재시도마다 본문이 달라진다. 본문과 키를 함께 붙들어
        // 두지 않으면 결과를 모르는 재시도가 자동구매를 두 건 만든다(서버는 본문 해시도 본다).
        const held = recreateAttempt.current
        const attempt = held?.id === id ? held : { id, body: { expiresAt: nextExpiry }, key: createIdempotencyKey() }
        recreateAttempt.current = attempt
        await tradeApi.recreateAutomaticPurchase(token, id, attempt.body, attempt.key)
        recreateAttempt.current = null
      }
      setNotice(action === 'cancel' ? '자동구매를 취소했습니다.' : action === 'extend' ? '만료 시각을 1시간 뒤로 연장했습니다.' : '같은 조건으로 자동구매를 다시 등록했습니다.')
      await load()
    } catch (cause) {
      // 4xx는 서버가 결과를 확정한 응답이다. 그 키를 계속 들고 있으면 같은 거절만 재생된다.
      if (cause instanceof ApiError && cause.status >= 400 && cause.status < 500
          && cause.code !== 'IDEMPOTENCY_REQUEST_IN_PROGRESS') recreateAttempt.current = null
      // 409는 우리가 들고 있는 version이 낡았다는 뜻이다(다른 탭·자동 매칭이 먼저 올렸다).
      // 새로 받아 두지 않으면 사용자가 다시 눌러도 같은 409만 반복된다. 처리 중 충돌은
      // 버전 문제가 아니라 잠시 뒤 다시 하면 되는 것이라 제외한다.
      // load()가 error를 비우므로 setError보다 먼저 부른다.
      if (cause instanceof ApiError && cause.status === 409
          && cause.code !== 'IDEMPOTENCY_REQUEST_IN_PROGRESS') await load()
      setError(cause)
    } finally { setBusyId(null) }
  }

  return <div className="grid gap-5">
    <h1 className="sr-only">자동구매 관리</h1>
    {notice && <p role="status" className="rounded-md bg-green-soft p-3 text-sm font-semibold text-brand-green">{notice}</p>}
    {error !== null && <ErrorState
      error={error instanceof ApiError && errorMessages[error.code] ? new Error(errorMessages[error.code]) : error}
      action={error instanceof ApiError && error.code === 'PAYMENT_METHOD_INVALID'
        ? <Link className={buttonClass()} to="/my/payments">결제수단 관리로 가기</Link>
        : <Button onClick={() => void load()}>다시 불러오기</Button>} />}
    {loading ? <LoadingState message="자동구매 목록을 불러오는 중이에요." /> : items.length === 0 ? <div className="grid min-h-[calc(100dvh-18rem)] place-items-center px-6 text-center md:min-h-[45dvh]">
      <p className="inline-flex items-center gap-1.5 text-sm font-normal text-ink-secondary">원하는 공연과 가격 조건으로 자동구매를 시작해보세요.<svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0 text-brand-green" fill="currentColor"><path d="M12 1.5c.9 6.1 4.4 9.6 10.5 10.5-6.1.9-9.6 4.4-10.5 10.5C11.1 16.4 7.6 12.9 1.5 12 7.6 11.1 11.1 7.6 12 1.5Z" /></svg></p>
    </div> : <><div className="grid gap-4 sm:grid-cols-2">{items.map((item) => {
      const title = titles[item.performanceId] ?? `공연 #${item.performanceId}`
      const card = <article className={`${cardClass} grid gap-3`}><div className="flex items-start justify-between gap-3"><div><h2 className="font-bold text-ink">{title}</h2><p className="mt-1 text-xs text-ink-secondary">{item.sessionId ? `회차 #${item.sessionId}` : '전체 회차'} · {item.quantity}매</p></div><span className="rounded-pill bg-soft px-2 py-1 text-xs font-bold">{labels[item.status]}</span></div>{reasonFor(item) && <p className="rounded-md bg-orange-soft p-3 text-xs leading-5 text-ink">{reasonFor(item)}</p>}<dl className="grid grid-cols-2 gap-2 text-sm"><div><dt className="text-xs text-ink-secondary">장당 상한</dt><dd className="font-bold">{won(item.maxUnitPrice)}</dd></div><div><dt className="text-xs text-ink-secondary">만료</dt><dd className="font-bold">{recordAt(item.expiresAt)}</dd></div></dl><div className="flex flex-wrap gap-2">{item.status === 'ACTIVE' && <><Button variant="secondary" disabled={busyId === item.id} onClick={() => void mutate(item.id, 'extend')}>1시간 연장</Button><span className="hidden md:contents"><Button variant="secondary" disabled={busyId === item.id} onClick={() => void mutate(item.id, 'cancel')}>자동구매 취소</Button></span></>}{terminal.has(item.status) && <Button disabled={busyId === item.id} onClick={() => void mutate(item.id, 'recreate')}>같은 조건으로 다시 등록</Button>}{item.status === 'PAYMENT_METHOD_INVALID' && <Link className={buttonClass('secondary')} to="/my/payments">결제수단 관리</Link>}{item.status === 'PAYMENT_PENDING' && <p className="text-xs text-ink-secondary">결제 결과가 나올 때까지 조건을 바꿀 수 없어요.</p>}{item.orderId && <Link className={buttonClass('secondary')} to={`/trade/${item.orderId}`}>주문 보기</Link>}</div></article>
      return item.status === 'ACTIVE' ? <SwipeActionRow key={item.id} actionLabel="취소" accessibleLabel={`${title} 자동구매 취소`} disabled={busyId === item.id} onAction={() => void mutate(item.id, 'cancel')}>{card}</SwipeActionRow> : <div key={item.id}>{card}</div>
    })}</div><p className="rounded-md bg-soft p-3 text-xs text-ink-secondary">멈추려면 취소하고 필요할 때 다시 등록하세요.</p></>}
  </div>
}
