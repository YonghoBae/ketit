import { Link } from 'react-router'
import { CheckCircleIcon } from '../../AppShell/icons'
import type { Seller } from '../../data/mockData'

/** 원본 detail `.seller` 카드. 판매자 프로필은 이번 범위 밖이라 `/my` 스텁으로 보낸다. */
export default function SellerCard({ seller }: { seller: Seller }) {
  return (
    <Link
      to="/my"
      className="flex items-center gap-3 rounded-md border border-line bg-surface p-4 transition-shadow hover:shadow-sm"
    >
      <span
        aria-hidden="true"
        className="grid size-11 shrink-0 place-items-center rounded-full bg-soft text-sm font-extrabold text-ink"
      >
        {seller.initials}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-1.5">
          <strong className="text-sm font-bold text-ink">{seller.name}</strong>
          <span className="text-xs font-extrabold text-brand-green">★ {seller.reviewScore}</span>
          {seller.verified && (
            <span className="flex items-center gap-0.5 text-xs font-semibold text-brand-green">
              <CheckCircleIcon className="size-3.5" />
              인증 판매자
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-xs text-ink-secondary">{seller.summary}</span>
      </span>
    </Link>
  )
}
