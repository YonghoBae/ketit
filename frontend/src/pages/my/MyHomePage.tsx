import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { USE_MOCK_API } from '../../config/runtime'
import Button from '../../features/common/Button'
import { LoadingState } from '../../features/common/AsyncState'
import { cardClass, MenuGroup, MenuItem } from '../../features/my/ui'
import { useMyProfile } from '../../features/profile/useProfileResource'
import { ProfileError } from '../../features/profile/ProfileFeedback'
import Avatar from '../../features/profile/Avatar'

const quickLinks = [
  ['구매 내역', '/my/purchases', 'purchase'],
  ['판매 관리', '/my/listings', 'sale'],
  ['찜한 티켓', '/my/wishlist', 'wishlist'],
] as const

const menuGroups = [
  {
    // `자동구매`(/agents)를 여기 두지 않는다. 하단 탭 2번과 같은 화면이라 중복이고,
    // 무엇보다 `MenuItem`의 `›`는 "들어갔다 나올 수 있다"는 약속인데 탭 루트에는
    // 뒤로가 없어 그 약속을 못 지킨다. 이 그룹의 나머지는 전부 /my/* 하위 화면이다.
    title: '구매 관리',
    entries: [
      ['내 가격제안', '/my/offers'],
      ['최근 본 티켓', '/my/recent'],
    ],
  },
  {
    // `내 매물 관리`(/my/listings)를 여기 두지 않는다. 위 `판매 관리` 타일과 같은
    // 화면이다 — 예전에는 타일이 /my/sales, 메뉴가 /my/listings로 갈려 있었고 한쪽에만
    // 수정·삭제가, 다른 쪽에만 판매 내역이 있었다.
    title: '판매 관리',
    entries: [
      ['내 판매 제재 이력', '/my/violations'],
    ],
  },
  {
    title: '결제 · 정산',
    entries: [
      ['등록 카드', '/my/payments'],
      ['정산 계좌', '/my/accounts'],
      ['포인트', '/my/points'],
    ],
  },
  {
    title: '프로필 · 계정',
    entries: [
      ['프로필 관리', '/my/profile'],
      ['배송지 관리', '/my/addresses'],
      ['알림 설정', '/my/notifications'],
    ],
  },
  {
    title: '리뷰 · 고객지원',
    entries: [
      ['받은 거래 리뷰', '/my/reviews'],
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
  return <Link to={to} className="flex min-h-[104px] min-w-0 flex-col items-center justify-center gap-2 px-2 py-4 text-center transition-colors hover:bg-soft">
    <span className="grid h-9 w-9 place-items-center text-brand-green">{icon}</span>
    <span className="text-sm font-bold text-ink">{label}</span>
  </Link>
}

function MyProfileOverview({ nickname, pointBalance, profileImageUrl }: { nickname: string; pointBalance: number; profileImageUrl?: string | null }) {
  return <section className={`${cardClass} grid gap-4`} aria-label="내 프로필 요약">
    <div className="flex items-center gap-3">
      <Avatar nickname={nickname} imageUrl={profileImageUrl} />
      <div className="min-w-0 flex-1">
        <h2 className="break-all text-xl font-extrabold">{nickname}</h2>
        <p className="mt-1 text-sm text-ink-secondary">보유 포인트 <strong className="text-ink">{pointBalance.toLocaleString('ko-KR')}P</strong></p>
      </div>
      <Link to="/my/profile" className="inline-flex min-h-11 shrink-0 items-center rounded-pill border border-line px-3 text-sm font-bold text-brand-green transition-colors hover:bg-soft">프로필 관리</Link>
    </div>
  </section>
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
    try {
      const request = logout()
      navigate('/', { replace: true })
      await request
    }
    finally { setBusy(false) }
  }
  return <div className="grid w-full gap-4">
    <h1 className="sr-only">MY</h1>
    {loading && <LoadingState />}
    {!!error && <ProfileError error={error} retry={() => void reload()} />}
    {profile && <>
      <MyProfileOverview nickname={profile.nickname} pointBalance={profile.pointBalance} profileImageUrl={profile.profileImageUrl} />
      {(profile.sellSuspendedUntil || profile.reactivationPendingListingCount > 0) && (
        <section className={`${cardClass} grid gap-2 text-sm`} aria-label="판매 계정 상태">
          {profile.sellSuspendedUntil && <p><strong>일시 판매 정지</strong> · 종료 예정 {new Date(profile.sellSuspendedUntil).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</p>}
          {profile.reactivationPendingListingCount > 0 && <p>다시 활성화할 매물이 {profile.reactivationPendingListingCount}개 있습니다. <Link className="font-bold text-brand-green underline" to="/my/listings">내 매물 관리</Link>에서 확인해주세요.</p>}
        </section>
      )}
      <section aria-labelledby="my-quick-links-title">
        <h2 id="my-quick-links-title" className="mb-2 px-1 text-base font-extrabold">거래 현황</h2>
        <div className="grid grid-cols-3 divide-x divide-line overflow-hidden rounded-md bg-surface shadow-sm">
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
