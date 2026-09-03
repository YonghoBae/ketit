import { useCallback } from 'react'
import { useParams } from 'react-router'
import { ApiError } from '../api/client'
import { LoadingState } from '../features/common/AsyncState'
import { cardClass } from '../features/my/ui'
import { useProfileResource } from '../features/profile/useProfileResource'
import { profileWorkspace } from '../features/profile/workspace'
import ProfileSummary from '../features/profile/ProfileSummary'
import { ProfileError, ProfilePreviewNotice } from '../features/profile/ProfileFeedback'
import SellerReviewSection from '../features/profile/SellerReviewSection'

export default function PublicProfilePage({ reviews = false }: { reviews?: boolean }) {
  const { userId } = useParams()
  const request = useCallback(() => {
    if (!userId || !/^[1-9]\d*$/.test(userId) || !Number.isSafeInteger(Number(userId))) return Promise.reject(new ApiError(404, 'USER_NOT_FOUND', '프로필을 찾을 수 없습니다.'))
    return profileWorkspace.publicProfile(Number(userId))
  }, [userId])
  const { data, loading, error, reload } = useProfileResource(userId ?? '', request)
  return <div className="mx-auto grid w-full max-w-3xl gap-4 px-4 py-6"><h1 className="text-2xl font-extrabold">{reviews ? '판매자 리뷰' : '판매자 프로필'}</h1><ProfilePreviewNotice />
    {loading && <LoadingState />}{!!error && <ProfileError error={error} retry={() => void reload()} />}
    {data && <><ProfileSummary profile={data} />{reviews ? <section className={cardClass} aria-label="판매자 리뷰 연결 영역" data-seller-id={data.id}><p role="status">판매자 리뷰 목록은 준비 중입니다.</p></section> : <SellerReviewSection sellerId={data.id} />}</>}
  </div>
}
