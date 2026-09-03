import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { USE_MOCK_API } from '../../config/runtime'
import Button from '../../features/common/Button'
import { LoadingState } from '../../features/common/AsyncState'
import { cardClass, MenuGroup, MenuItem } from '../../features/my/ui'
import { useMyProfile } from '../../features/profile/useProfileResource'
import ProfileSummary from '../../features/profile/ProfileSummary'
import { ProfileError, ProfilePreviewNotice } from '../../features/profile/ProfileFeedback'
import SellerReviewSection from '../../features/profile/SellerReviewSection'

const entries = [
  ['주문 채팅', '/chat'],
  ['내 가격제안', '/my/offers'],
  ['정산 계좌', '/my/accounts'], ['등록 카드', '/my/payments'], ['알림함', '/notifications'],
  ['자동구매 · 예약구매', '/agents'], ['구매 내역', '/my/purchases'], ['판매 내역', '/my/sales'],
  ['포인트', '/my/points'], ['내 매물 관리', '/my/listings'], ['내 판매 제재 이력', '/my/violations'],
  ['찜한 티켓', '/my/wishlist'], ['최근 본 티켓', '/my/recent'], ['배송지 관리', '/my/addresses'],
  ['알림 설정', '/my/notifications'], ['고객센터', '/my/support'],
] as const

export default function MyHomePage() {
  const { data: profile, loading, error, reload } = useMyProfile()
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  async function signOut() {
    if (USE_MOCK_API) { setNotice('미리보기에는 실제 로그인 세션이 없습니다.'); return }
    setBusy(true)
    try { await logout(); navigate('/login', { replace: true }) }
    finally { setBusy(false) }
  }
  return <div className="mx-auto grid w-full max-w-3xl gap-4 px-4 py-6">
    <h1 className="text-2xl font-extrabold">MY</h1><ProfilePreviewNotice />
    {loading && <LoadingState />}
    {!!error && <ProfileError error={error} retry={() => void reload()} />}
    {profile && <>
      <ProfileSummary profile={profile} />
      <section className={`${cardClass} grid gap-3`} aria-label="내 계정 정보">
        <p className="break-all text-sm">{profile.email}</p>
        <p className="text-sm">휴대전화: {profile.phoneNumber ?? '등록되지 않음'} · {profile.phoneVerified ? '인증 완료' : '미인증'}</p>
        <div className="flex flex-wrap gap-4"><Link className="inline-flex min-h-11 items-center font-bold text-green-deep" to="/my/profile">프로필 관리</Link><Link className="inline-flex min-h-11 items-center font-bold" to={`/users/${profile.id}`}>내 공개 프로필 보기</Link></div>
        {profile.sellSuspendedUntil && <p className="text-sm">판매 정지 종료 예정: {new Date(profile.sellSuspendedUntil).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</p>}
        {profile.reactivationPendingListingCount > 0 && <p className="text-sm">다시 활성화할 매물이 {profile.reactivationPendingListingCount}개 있습니다. <Link className="underline" to="/my/listings">내 매물 관리</Link>에서 확인해주세요.</p>}
        <p className="font-bold">보유 포인트: {typeof profile.pointBalance === 'number' ? `${profile.pointBalance.toLocaleString('ko-KR')}P` : '확인 필요'}</p>
      </section>
      <SellerReviewSection sellerId={profile.id} />
      <nav aria-label="마이페이지 메뉴"><MenuGroup title="내 활동 · 계정 관리">{entries.map(([label, to]) => <MenuItem key={to} icon={null} label={label} value="" to={to} />)}</MenuGroup></nav>
      <Button variant="secondary" busy={busy} onClick={() => void signOut()}>로그아웃</Button>
      {notice && <p role="status">{notice}</p>}
    </>}
  </div>
}
