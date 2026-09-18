import type { PublicProfile } from '../../api/profiles'
import type { SellerStatus } from '../../api/types'
import { cardClass } from '../my/ui'

const sellerStatusLabels: Record<SellerStatus, string> = { ACTIVE: '판매 가능', TEMPORARILY_SUSPENDED: '일시 판매 정지', PERMANENTLY_SUSPENDED: '영구 판매 정지' }
export default function ProfileSummary({ profile }: { profile: PublicProfile }) {
  return <section className={`${cardClass} grid gap-4`} aria-label="판매자 공개 정보">
    <div className="flex items-center gap-3"><span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full bg-green-soft text-xl font-bold text-brand-green">{[...profile.nickname][0]}</span><h2 className="min-w-0 break-all text-xl font-extrabold">{profile.nickname}</h2></div>
    <dl className="grid grid-cols-2 gap-4 text-sm">
      <div><dt className="text-xs text-ink-secondary">판매 상태</dt><dd className="mt-1 font-bold">{sellerStatusLabels[profile.sellerStatus] ?? '상태 확인 필요'}</dd></div>
      <div><dt className="text-xs text-ink-secondary">리뷰 평점</dt><dd className="mt-1 font-bold">{profile.reviewScore === null ? '아직 받은 리뷰가 없습니다' : `${profile.reviewScore} / 5`}</dd></div>
      <div><dt className="text-xs text-ink-secondary">판매자 취소</dt><dd className="mt-1 font-bold">{profile.sellerCancelledOrderCount}건</dd></div>
      <div><dt className="text-xs text-ink-secondary">Encore Vibe</dt><dd className="mt-1 font-bold text-brand-green">{profile.encoreVibeScore} / 100</dd></div>
    </dl>
    <meter className="h-3 w-full accent-green-700" aria-label="Encore Vibe" min={0} max={100} value={profile.encoreVibeScore}>{profile.encoreVibeScore} / 100</meter>
    <p className="text-xs text-ink-secondary">평점과 Encore Vibe는 서로 다른 지표입니다.</p>
  </section>
}
