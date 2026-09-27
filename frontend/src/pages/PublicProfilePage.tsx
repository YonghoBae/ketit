import { useCallback } from 'react'
import { useParams } from 'react-router'
import { ApiError } from '../api/client'
import { LoadingState } from '../features/common/AsyncState'
import { useProfileResource } from '../features/profile/useProfileResource'
import { profileWorkspace } from '../features/profile/workspace'
import ProfileSummary from '../features/profile/ProfileSummary'
import { ProfileError } from '../features/profile/ProfileFeedback'
import SellerReviewSection from '../features/profile/SellerReviewSection'
import VibeCard from '../features/profile/VibeCard'

export default function PublicProfilePage() {
  const { userId } = useParams()
  const request = useCallback(() => {
    if (!userId || !/^[1-9]\d*$/.test(userId) || !Number.isSafeInteger(Number(userId))) return Promise.reject(new ApiError(404, 'USER_NOT_FOUND', '프로필을 찾을 수 없습니다.'))
    return profileWorkspace.publicProfile(Number(userId))
  }, [userId])
  const { data, loading, error, reload } = useProfileResource(userId ?? '', request)
  return <div className="grid w-full gap-4"><h1 className="sr-only">판매자 프로필</h1>
    {loading && <LoadingState />}{!!error && <ProfileError error={error} retry={() => void reload()} />}
    {data && <><ProfileSummary profile={data} /><VibeCard score={data.encoreVibeScore} /><SellerReviewSection sellerId={data.id} showSummary={false} /></>}
  </div>
}
