import { useCallback, useEffect, useState } from 'react'
import { catalogApi, type PerformanceSyncFailureReason, type PerformanceSyncRun } from '../api'
import { useAuth } from '../auth/AuthProvider'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import Button from '../features/common/Button'
import { EmptyNote } from '../features/my/ui'

const failureLabels: Record<PerformanceSyncFailureReason, string> = { REQUIRED_FIELD_MISSING: '필수 정보 누락', MALFORMED_RESPONSE: '응답 형식 오류', KOPIS_CALL_FAILED: 'KOPIS 호출 실패', PERSIST_FAILED: '저장 실패' }
const dateTime = (value: string) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value))

function SyncRunCard({ run }: { run: PerformanceSyncRun }) {
  const completed = run.finishedAt !== null
  return <li className="grid gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-extrabold text-ink">적재 실행 #{run.id}</h2><p className="mt-1 text-sm text-ink-secondary">시작 {dateTime(run.startedAt)}</p></div><div className="flex flex-wrap gap-2 text-xs font-bold"><span className={`rounded-sm px-2 py-1 ${completed ? 'bg-green-soft text-green-dark' : 'bg-orange-soft text-ink'}`}>{completed ? '완료' : '진행 중'}</span>{run.budgetExhausted && <span className="rounded-sm bg-soft px-2 py-1 text-ink">호출 한도 소진</span>}</div></div>
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[['시도', run.attemptedCount], ['신규', run.createdCount], ['갱신', run.updatedCount], ['건너뜀', run.skippedCount]].map(([label, value]) => <div key={label} className="rounded-md bg-soft p-3"><dt className="text-xs text-ink-secondary">{label}</dt><dd className="mt-1 text-lg font-extrabold text-ink">{value.toLocaleString()}건</dd></div>)}</dl>
    <p className="text-sm text-ink-secondary">종료 {run.finishedAt ? dateTime(run.finishedAt) : '아직 실행 중입니다.'}</p>
    {run.failures.length > 0 && <details className="rounded-md border border-line bg-page p-3"><summary className="cursor-pointer text-sm font-bold text-ink">실패 항목 {run.failures.length}건</summary><ul className="mt-3 grid gap-2">{run.failures.map((failure, index) => <li key={`${failure.kopisId}-${index}`} className="flex flex-wrap justify-between gap-2 text-sm"><code className="font-bold text-ink">{failure.kopisId}</code><span className="text-ink-secondary">{failureLabels[failure.reason] ?? failure.reason}</span></li>)}</ul></details>}
  </li>
}

export default function PerformanceSyncRunsPage() {
  const { token } = useAuth()
  const [items, setItems] = useState<PerformanceSyncRun[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasNext, setHasNext] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const load = useCallback(async (cursor?: string) => {
    if (!token) return
    if (cursor) setLoadingMore(true)
    else setLoading(true)
    setError(null)
    try { const page = await catalogApi.performanceSyncRuns(token, cursor); setItems((current) => cursor ? [...current, ...page.items.filter((item) => !current.some((old) => old.id === item.id))] : page.items); setNextCursor(page.nextCursor); setHasNext(page.hasNext) }
    catch (cause) { setError(cause) } finally { setLoading(false); setLoadingMore(false) }
  }, [token])
  // eslint-disable-next-line react/set-state-in-effect
  useEffect(() => { void load() }, [load])
  return <div className="mx-auto grid max-w-[860px] gap-5"><div><h1 className="text-2xl font-extrabold text-ink">공연 적재 이력</h1><p className="mt-1 text-sm text-ink-secondary">KOPIS 주간 적재 실행 결과를 최근 순으로 확인합니다.</p></div>{error !== null && <ErrorState error={error} title="적재 이력을 불러오지 못했어요." action={<Button onClick={() => void load()}>다시 불러오기</Button>} />}{loading ? <LoadingState message="공연 적재 이력을 불러오는 중이에요." /> : error !== null && items.length === 0 ? null : items.length === 0 ? <EmptyNote>아직 공연 적재 실행 이력이 없습니다.</EmptyNote> : <ul className="grid gap-4">{items.map((run) => <SyncRunCard key={run.id} run={run} />)}</ul>}{hasNext && <Button variant="secondary" busy={loadingMore} onClick={() => nextCursor && void load(nextCursor)}>이력 더 보기</Button>}<p className="text-center text-xs text-ink-secondary">호출 한도 소진은 실패가 아니며, 남은 공연은 다음 주간 실행에서 처리됩니다.</p></div>
}
