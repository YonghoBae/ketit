import { useEffect, useState } from 'react'
import type { UserProfile } from '../../api'
import Button from '../common/Button'
import { LoadingState } from '../common/AsyncState'
import type { AdminDisputeApi } from './api'
import { AdminError } from './shared'

export default function RelatedUser({ api, token, id, title }: { api: AdminDisputeApi; token: string; id: number; title: string }) {
  const [data, setData] = useState<UserProfile | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    api.user(token, id).then(value => { if (active) setData(value) }).catch(e => { if (active) setError(e) })
    return () => { active = false }
  }, [api, token, id, attempt])
  return <section className="min-w-0 rounded-md border border-line p-4" aria-label={title}>
    <h3 className="font-bold">{title} · 회원 {id}</h3>
    {error ? <AdminError error={error} retry={() => { setError(null); retry(n => n + 1) }} /> : !data ? <LoadingState /> : <dl className="mt-3 grid gap-2 break-all text-sm">
      <div><dt>닉네임</dt><dd>{data.nickname}</dd></div>
      <div><dt>판매 상태</dt><dd>{data.sellerStatus}</dd></div>
      <div><dt>판매 정지 종료</dt><dd>{data.sellSuspendedUntil ?? '없음'}</dd></div>
      <div><dt>판매자 취소 누적</dt><dd>{data.sellerCancelledOrderCount}건</dd></div>
      <div><dt>평점</dt><dd>{data.reviewScore ?? '리뷰 없음'}</dd></div>
      <div><dt>Encore Vibe</dt><dd>{data.encoreVibeScore}</dd></div>
      <div><dt>재활성화 대기 매물</dt><dd>{data.reactivationPendingListingCount}건</dd></div>
    </dl>}
    {data && <Button variant="secondary" className="mt-3" onClick={() => { setData(null); setError(null); retry(n => n + 1) }}>회원 다시 조회</Button>}
  </section>
}
