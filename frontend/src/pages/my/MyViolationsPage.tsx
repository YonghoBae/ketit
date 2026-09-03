import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import type { ViolationPage } from '../../api/profiles'
import Button from '../../features/common/Button'
import { LoadingState } from '../../features/common/AsyncState'
import { cardClass, EmptyNote } from '../../features/my/ui'
import { useMyProfile, useProfileResource } from '../../features/profile/useProfileResource'
import { profileWorkspace } from '../../features/profile/workspace'
import { ProfileError, ProfilePreviewNotice } from '../../features/profile/ProfileFeedback'

const date = (value: string) => new Date(value).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })
function ViolationItems({ initial, token, userId }: { initial: ViolationPage; token: string; userId: number }) {
  const [page, setPage] = useState(initial)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const active = useRef(true)
  useEffect(() => { active.current = true; return () => { active.current = false } }, [])
  async function more() {
    if (pending.current) return
    pending.current = true; setBusy(true); setError(null)
    try {
      if (!page.nextCursor) throw new Error('다음 이력을 불러올 수 없습니다. 잠시 후 다시 시도해주세요.')
      const next = await profileWorkspace.violations(token, userId, page.nextCursor)
      if (next.hasNext && (!next.nextCursor || next.nextCursor === page.nextCursor)) throw new Error('다음 이력을 불러올 수 없습니다.')
      if (active.current) setPage({ ...next, items: [...page.items, ...next.items.filter(item => !page.items.some(old => old.id === item.id))] })
    } catch (caught) { if (active.current) setError(caught) }
    finally { pending.current = false; if (active.current) setBusy(false) }
  }
  if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return <ProfileError error={error} retry={() => undefined} />
  return <div className="grid gap-3">
    {page.items.length === 0 && <EmptyNote action={{ label: '마이페이지로 돌아가기', to: '/my' }}>판매 제재 이력이 없습니다.</EmptyNote>}
    {page.items.map(item => <article key={item.id} className={`${cardClass} grid gap-2 text-sm`}><h2 className="font-bold">{item.sequenceNo}차 · {item.type === 'FALSE_ADJACENCY' ? '허위 연석 정보' : '판매 제재'}</h2><p>처리 시각: {date(item.createdAt)}</p><p>정지 종료: {item.suspendedUntil ? date(item.suspendedUntil) : '영구 정지'}</p><p>분쟁 번호: {item.disputeId} · 처리자: {item.resolvedBy}</p></article>)}
    {!!error && <ProfileError error={error} retry={() => void more()} />}
    {page.hasNext && <Button busy={busy} onClick={() => void more()}>이력 더 보기</Button>}
  </div>
}
function ViolationList({ token, userId }: { token: string; userId: number }) {
  const request = useCallback(() => profileWorkspace.violations(token, userId), [token, userId])
  const { data, loading, error, reload } = useProfileResource(`${token}:${userId}`, request)
  return <>{loading && <LoadingState />}{!!error && <ProfileError error={error} retry={() => void reload()} />}{data && <ViolationItems initial={data} token={token} userId={userId} />}</>
}
export default function MyViolationsPage() {
  const { data, token, loading, error, reload } = useMyProfile()
  return <div className="mx-auto grid w-full max-w-3xl gap-4 px-4 py-6"><h1 className="text-2xl font-extrabold">내 판매 제재 이력</h1><ProfilePreviewNotice />
    {loading && <LoadingState />}{!!error && <ProfileError error={error} retry={() => void reload()} />}
    {data && token && <ViolationList key={`${token}:${data.id}`} token={token} userId={data.id} />}
  </div>
}
