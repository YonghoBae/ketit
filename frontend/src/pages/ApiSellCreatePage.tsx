import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ApiError, type Listing } from '../api'
import { useAuth } from '../auth/AuthProvider'
import Button from '../features/common/Button'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import ListingEditor from '../features/sell/ListingEditor'
import { listingWorkspace } from '../features/sell/workspace'
import type { SellerEligibility } from '../features/sell/listingWorkspace'

export default function ApiSellCreatePage() {
  const { listingId } = useParams()
  const { token } = useAuth()
  const navigate = useNavigate()
  const [retry, setRetry] = useState(0)
  const [data, setData] = useState<{ eligibility: SellerEligibility; original?: Listing } | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    // A route/token change invalidates the previously authorized resource.
    // eslint-disable-next-line react/set-state-in-effect
    setLoading(true); setError(null); setData(null)
    const load = async () => {
      if (!token) throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.')
      if (listingId && (!/^\d+$/.test(listingId) || !Number.isSafeInteger(Number(listingId)) || Number(listingId) < 1)) throw new ApiError(404, 'LISTING_NOT_FOUND', '매물을 찾을 수 없습니다.')
      const [eligibility, original] = await Promise.all([listingWorkspace.eligibility(token), listingId ? listingWorkspace.get(Number(listingId)) : undefined])
      if (original && original.sellerId !== eligibility.userId) throw new ApiError(403, 'FORBIDDEN', '본인 매물만 수정할 수 있습니다.')
      if (active) setData({ eligibility, original })
    }
    load().catch((cause) => { if (active) setError(cause) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [listingId, token, retry])
  // 시트가 화면을 전부 덮으므로 이 래퍼도 늘어나야 한다 — 안 그러면 폼의 고정 버튼바가
  // 화면 바닥이 아니라 내용 끝에 멈춘다.
  return <div className="flex min-w-0 flex-1 flex-col gap-5">
    {/* 제목은 시트가 그린다(`Modal`의 `tall` → `h1`). 여기 또 두면 스크린리더가 같은 말을
        두 번 읽고 `h2 → h1` 순서가 되어 계층이 뒤집힌다. */}
    {loading ? <LoadingState message="판매자 정보를 확인하고 있어요." /> : error ? <ErrorState error={error} action={<Button onClick={() => setRetry((value) => value + 1)}>다시 불러오기</Button>} /> : data && token &&
      <ListingEditor key={`${listingId ?? 'new'}-${retry}`} api={listingWorkspace} token={token} eligibility={data.eligibility} original={data.original}
        onReload={() => setRetry((value) => value + 1)} onSaved={() => navigate('/my/listings', { replace: true, state: { notice: listingId ? '변경 내용을 저장했습니다. 최신 매물 상태를 확인해주세요.' : '매물을 등록했습니다. 최신 매물 상태를 확인해주세요.' } })} />}
  </div>
}
