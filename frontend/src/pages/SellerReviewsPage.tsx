import { useParams } from 'react-router'
import { ApiError } from '../api/client'
import SellerReviewSection from '../features/profile/SellerReviewSection'
import { ReviewError, ReviewPreviewNotice } from '../features/reviews/ReviewFeedback'

export default function SellerReviewsPage() {
  const { userId } = useParams()
  const valid = !!userId && /^[1-9]\d*$/.test(userId) && Number.isSafeInteger(Number(userId))
  return <div className="mx-auto grid w-full max-w-3xl gap-4 px-4 py-6"><h1 className="text-2xl font-extrabold">판매자 거래 리뷰</h1><ReviewPreviewNotice />{valid ? <SellerReviewSection sellerId={Number(userId)} /> : <ReviewError error={new ApiError(404, 'USER_NOT_FOUND', '판매자를 찾을 수 없습니다.')} retry={() => undefined} />}</div>
}
