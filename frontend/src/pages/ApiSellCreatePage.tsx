import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError, type Listing } from '../api'
import { useAuth } from '../auth/AuthProvider'
import { USE_MOCK_API } from '../config/runtime'
import Button from '../features/common/Button'
import { buttonClass } from '../features/common/buttonStyles'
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
  return <div className="mx-auto grid max-w-[680px] gap-5">
    <div className="flex items-center justify-between gap-3"><h1 className="text-2xl font-extrabold">{listingId ? '매물 수정' : '판매 등록'}</h1><Link className={buttonClass('secondary')} to="/my/listings">내 매물 관리</Link></div>
    {USE_MOCK_API && <p className="rounded-md bg-soft p-3 text-sm">미리보기 모드입니다. 예시 데이터로 동작하며 서버에 저장되지 않습니다. 새로고침하면 초기화됩니다.</p>}
    {loading ? <LoadingState message="판매자 정보를 확인하고 있어요." /> : error ? <ErrorState error={error} action={<Button onClick={() => setRetry((value) => value + 1)}>다시 불러오기</Button>} /> : data && token &&
      <ListingEditor key={`${listingId ?? 'new'}-${retry}`} api={listingWorkspace} token={token} eligibility={data.eligibility} original={data.original}
        onReload={() => setRetry((value) => value + 1)} onSaved={() => navigate('/my/listings', { replace: true, state: { notice: listingId ? '변경 내용을 저장했습니다. 최신 매물 상태를 확인해주세요.' : '매물을 등록했습니다. 최신 매물 상태를 확인해주세요.' } })} />}
  </div>
}
