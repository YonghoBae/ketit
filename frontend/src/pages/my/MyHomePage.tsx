import { useState, type ReactNode } from 'react'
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

const quickLinks = [
  ['구매 내역', '/my/purchases', 'purchase'],
  ['판매 관리', '/my/sales', 'sale'],
  ['찜한 티켓', '/my/wishlist', 'wishlist'],
] as const

const menuGroups = [
  {
    title: '내 거래',
    entries: [
      ['주문 채팅', '/chat'],
      ['내 가격제안', '/my/offers'],
      ['내 매물 관리', '/my/listings'],
      ['받은 거래 리뷰', '/my/reviews'],
    ],
  },
  {
    title: '자동구매',
    entries: [['자동구매 · 예약구매', '/agents']],
  },
  {
    title: '결제 · 계정',
    entries: [
      ['정산 계좌', '/my/accounts'],
      ['등록 카드', '/my/payments'],
      ['포인트', '/my/points'],
      ['내 판매 제재 이력', '/my/violations'],
    ],
  },
  {
    title: '관심 · 설정',
    entries: [
      ['최근 본 티켓', '/my/recent'],
      ['배송지 관리', '/my/addresses'],
      ['알림 설정', '/my/notifications'],
      ['고객센터', '/my/support'],
    ],
  },
] as const

function QuickLinkIcon({ type }: { type: (typeof quickLinks)[number][2] }) {
  const common = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
  if (type === 'purchase') return <svg {...common}><path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5" /></svg>
  if (type === 'sale') return <svg {...common}><path d="M4 7h16l-1 13H5L4 7ZM8 7a4 4 0 0 1 8 0" /></svg>
  return <svg {...common}><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.9-8.6a5.5 5.5 0 0 0-.1-7.8z" /></svg>
}

function QuickLink({ label, to, icon }: { label: string; to: string; icon: ReactNode }) {
  return <Link to={to} className="flex min-h-[104px] min-w-0 flex-col items-center justify-center gap-2 rounded-md bg-surface px-2 py-4 text-center shadow-sm transition-transform hover:-translate-y-0.5">
    <span className="grid h-11 w-11 place-items-center rounded-pill bg-green-soft text-green-deep">{icon}</span>
    <span className="text-sm font-bold text-ink">{label}</span>
  </Link>
}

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
      <section aria-labelledby="my-quick-links-title">
        <h2 id="my-quick-links-title" className="mb-2 px-1 text-base font-extrabold">거래 현황</h2>
        <div className="grid grid-cols-3 gap-2">
          {quickLinks.map(([label, to, type]) => <QuickLink key={to} label={label} to={to} icon={<QuickLinkIcon type={type} />} />)}
        </div>
      </section>
      <nav aria-label="마이페이지 메뉴">
        {menuGroups.map((group) => <MenuGroup key={group.title} title={group.title}>
          {group.entries.map(([label, to]) => <MenuItem key={to} icon={null} label={label} value="" to={to} />)}
        </MenuGroup>)}
      </nav>
      <Button variant="secondary" busy={busy} onClick={() => void signOut()}>로그아웃</Button>
      {notice && <p role="status">{notice}</p>}
    </>}
  </div>
}
