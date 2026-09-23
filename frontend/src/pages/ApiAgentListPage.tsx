import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { catalogApi } from '../api/catalog'
import { ApiError, createIdempotencyKey } from '../api/client'
import { tradeApi, type AutomaticPurchase } from '../api/commerce'
import { useAuth } from '../auth/AuthProvider'
import Button from '../features/common/Button'
import { buttonClass } from '../features/common/buttonStyles'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import Modal from '../features/common/Modal'
import { cardClass, TabBar } from '../features/my/ui'
import AgentRunningCard from '../features/agents/AgentRunningCard'
import AgentEndedCard from '../features/agents/AgentEndedCard'
import { sessionAt } from '../features/common/datetime'

const RUNNING = new Set<AutomaticPurchase['status']>(['ACTIVE', 'PAYMENT_PENDING'])

/**
 * 서버가 거절한 이유를 사용자의 다음 행동으로 옮긴다.
 *
 * <p>특히 재등록의 409 PAYMENT_METHOD_INVALID가 중요하다 — 카드가 해지·미확정이면 이 버튼은
 * 몇 번을 눌러도 실패한다(trade-api.md §recreate). 이유를 말해 주지 않으면 막다른 길이 된다.
 */
const errorMessages: Record<string, string> = {
  PAYMENT_METHOD_INVALID: '연결된 카드를 쓸 수 없습니다. 결제수단을 등록하거나 교체한 뒤 다시 시도해주세요.',
  AGENT_NOT_RECREATABLE: '아직 끝나지 않은 자동구매예요. 결과가 나온 뒤에 다시 등록할 수 있습니다.',
  AGENT_ALREADY_RECREATED: '이미 같은 조건으로 다시 등록했어요. 새 조건으로 등록해주세요.',
  VERSION_CONFLICT: '다른 곳에서 먼저 변경됐습니다. 최신 목록을 다시 불러왔어요.',
  IDEMPOTENCY_KEY_REUSED: '요청 내용이 변경되었습니다. 다시 시도해주세요.',
  IDEMPOTENCY_REQUEST_IN_PROGRESS: '이전 요청을 처리하고 있습니다. 잠시 후 다시 시도해주세요.',
}

export default function ApiAgentListPage() {
  const { token } = useAuth()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  // 바깥 구매 관리가 이미 `?tab=`을 쓴다 — 안쪽 탭은 `?sub=`로 겹치지 않게 한다.
  const tab = params.get('sub') === 'ended' ? 'ended' : 'running'
  const setTab = (next: string) => setParams((prev) => {
    const merged = new URLSearchParams(prev)
    if (next === 'running') merged.delete('sub'); else merged.set('sub', next)
    return merged
  }, { replace: true })

  const [items, setItems] = useState<AutomaticPurchase[]>([])
  const [titles, setTitles] = useState<Record<number, string>>({})
  const [posters, setPosters] = useState<Record<number, string | null>>({})
  const [eventInfo, setEventInfo] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [notice, setNotice] = useState((location.state as { notice?: string } | null)?.notice ?? '')
  const [cancelTarget, setCancelTarget] = useState<AutomaticPurchase | null>(null)

  // 1분에 한 번만 올린다. 카드마다 타이머를 두지 않는다(설계 §3.4).
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const load = useCallback(async () => {
    if (!token) return
    setLoading(true); setError(null)
    try {
      const page = await tradeApi.automaticPurchases(token)
      const ids = [...new Set(page.items.map((item) => item.performanceId))]
      const performances = await Promise.all(ids.map((id) => catalogApi.performance(id)))
      const sessionPages = await Promise.all(ids.map((id) => catalogApi.sessions(id)))
      const nextEventInfo: Record<string, string> = {}
      sessionPages.forEach((page, index) => {
        page.items.forEach((session) => {
          nextEventInfo[`${ids[index]}:${session.id}`] = `${sessionAt(session.startsAt)} · ${performances[index].venueName}`
        })
      })
      setItems(page.items)
      setTitles(Object.fromEntries(performances.map((item) => [item.id, item.title])))
      setPosters(Object.fromEntries(performances.map((item) => [item.id, item.posterUrl])))
      setEventInfo(nextEventInfo)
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
      // 재등록된 자동구매는 ACTIVE라 진행 중 탭에 있다 — 지난 탭에 머물면 방금 만든 걸 볼 수 없다.
      if (action === 'recreate') setTab('running')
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

  const running = items.filter((item) => RUNNING.has(item.status))
  const ended = items.filter((item) => !RUNNING.has(item.status))
  const shown = tab === 'running' ? running : ended
  // 이미 재생성된 원본은 목록에서 알아본다 — 다시 눌러도 409만 나는 버튼을 지운다(AP-REG-007).
  const recreatedSources = new Set(items.map((item) => item.sourceAgentId).filter((id): id is number => id !== null))

  return <div className="grid gap-5">
    {notice && <p role="status" className="rounded-md bg-green-soft p-3 text-sm font-semibold text-brand-green">{notice}</p>}
    {error !== null && <ErrorState
      error={error instanceof ApiError && errorMessages[error.code] ? new Error(errorMessages[error.code]) : error}
      action={error instanceof ApiError && error.code === 'PAYMENT_METHOD_INVALID'
        ? <Link className={buttonClass()} to="/my/payments">결제수단 관리로 가기</Link>
        : <Button onClick={() => void load()}>다시 불러오기</Button>} />}
    {loading ? <LoadingState message="자동구매 목록을 불러오는 중이에요." /> : <>
      <TabBar
        active={tab}
        onSelect={setTab}
        tabs={[
          { id: 'running', label: '진행 중', count: running.length },
          { id: 'ended', label: '지난 자동구매', count: ended.length },
        ]}
      />
      {shown.length === 0
        ? <div className={`${cardClass} grid justify-items-center gap-3 py-10 text-center`}>
            <p className="text-sm text-ink-secondary">
              {tab === 'running' ? '지금 기다리는 자동구매가 없어요.' : '끝난 자동구매가 없어요.'}
            </p>
            <Link className={buttonClass()} to="/agents">자동구매 등록하기</Link>
          </div>
        : <div className="grid gap-4 md:grid-cols-2">
            {shown.map((item) => {
              const title = titles[item.performanceId] ?? `공연 #${item.performanceId}`
              if (RUNNING.has(item.status)) {
                return <AgentRunningCard key={item.id} agent={item} title={title}
                  eventInfo={item.sessionId === null ? '전체 회차' : eventInfo[`${item.performanceId}:${item.sessionId}`]}
                  posterUrl={posters[item.performanceId] ?? null} now={now} busy={busyId === item.id}
                  onExtend={() => void mutate(item.id, 'extend')} onCancel={() => setCancelTarget(item)} />
              }
              return <AgentEndedCard key={item.id} agent={item} title={title} busy={busyId === item.id}
                eventInfo={item.sessionId === null ? '전체 회차' : eventInfo[`${item.performanceId}:${item.sessionId}`]}
                recreated={recreatedSources.has(item.id)} onRecreate={() => void mutate(item.id, 'recreate')} />
            })}
          </div>}
    </>}
    <Modal
      open={cancelTarget !== null}
      onClose={() => setCancelTarget(null)}
      title={cancelTarget ? `${titles[cancelTarget.performanceId] ?? `공연 #${cancelTarget.performanceId}`} 자동구매를 취소할까요?` : '자동구매를 취소할까요?'}
      placement="bottom"
    >
      <p className="text-sm text-ink-secondary">취소하면 이 조건으로 더 이상 매물을 찾지 않아요. 같은 조건으로 다시 등록할 수 있어요.</p>
      <div className="mt-5 flex gap-2">
        <Button variant="secondary" onClick={() => setCancelTarget(null)}>그대로 두기</Button>
        <Button variant="danger" onClick={() => { const target = cancelTarget; setCancelTarget(null); if (target) void mutate(target.id, 'cancel') }}>
          취소할게요
        </Button>
      </div>
    </Modal>
  </div>
}
