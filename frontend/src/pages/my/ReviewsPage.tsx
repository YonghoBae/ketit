import { useCallback } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import { LoadingState } from '../../features/common/AsyncState'
import SellerReviewSection from '../../features/profile/SellerReviewSection'
import { ReviewError, ReviewPreviewNotice } from '../../features/reviews/ReviewFeedback'
import { useReviewResource, useReviewToken } from '../../features/reviews/useReviewResource'
import { reviewWorkspace } from '../../features/reviews/workspace'

export default function ReviewsPage() {
  const token = useReviewToken()
  const request = useCallback(async () => {
    if (!token) throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.')
    return reviewWorkspace.me(token)
  }, [token])
  const { data, loading, error, reload } = useReviewResource(token ?? 'anonymous', request)
  return <div className="mx-auto grid w-full max-w-3xl gap-4 px-4 py-6"><h1 className="text-2xl font-extrabold">받은 거래 리뷰</h1><ReviewPreviewNotice />
    <Link className="inline-flex min-h-11 items-center font-bold text-green-deep" to="/my/reviews/write">확정 주문 · 거래 리뷰</Link>
    {loading && <LoadingState />}{!!error && <ReviewError error={error} retry={() => void reload()} />}{data && <SellerReviewSection key={`${token}:${data.id}`} sellerId={data.id} />}
  </div>
}
