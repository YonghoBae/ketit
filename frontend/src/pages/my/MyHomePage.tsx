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
import { recordAt } from '../../features/common/datetime'

const quickLinks = [
  ['구매 내역', '/my/purchases', 'purchase'],
  ['판매 관리', '/my/listings', 'sale'],
  ['찜한 공연', '/my/wishlist', 'wishlist'],
] as const

/**
 * 타일 바로 아래의 단독 줄. 그룹 제목을 붙이지 않는다 — 항목이 하나뿐인데 제목을 달면
 * 그것이 분류가 아니라 그 항목의 상위 화면 이름처럼 읽힌다(예전 `판매 관리` 그룹이 그랬다).
 *
 * <p><b>보낸 제안만 여기 둔다.</b> 받은 제안은 판매 관리의 매물 카드가 맡는다 — 판매자가
 * 알고 싶은 것은 "제안이 몇 건 왔나"가 아니라 "어느 매물에 왔나"이고, 그 답은 매물 옆에만
 * 있을 수 있다. 예전에는 한 화면이 보낸/받은을 토글로 겸하면서 `구매 관리` 그룹에 있었고,
 * 그래서 판매자가 받은 제안을 보려면 구매 메뉴를 눌러야 했다.
 */
const buyerOffers = ['보낸 가격제안', '/my/offers?role=BUYER'] as const

const menuGroups = [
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
      ['비밀번호 변경', '/password-reset?mode=change'],
      ['배송지 관리', '/my/addresses'],
      ['알림 설정', '/my/notifications'],
      ['판매 제재 이력', '/my/violations'],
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
          {profile.sellSuspendedUntil && <p><strong>일시 판매 정지</strong> · 종료 예정 {recordAt(profile.sellSuspendedUntil)}</p>}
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
        <div className="mb-3 overflow-hidden rounded-md bg-surface shadow-sm">
          <MenuItem icon={null} label={buyerOffers[0]} value="" to={buyerOffers[1]} />
        </div>
        {menuGroups.map((group) => <MenuGroup key={group.title} title={group.title}>
          {group.entries.map(([label, to]) => <MenuItem key={to} icon={null} label={label} value="" to={to} />)}
        </MenuGroup>)}
      </nav>
      <Button variant="secondary" busy={busy} onClick={() => void signOut()}>로그아웃</Button>
      {notice && <p role="status">{notice}</p>}
    </>}
  </div>
}
