import { Link } from 'react-router'
import type { Seller } from '../../data/mockData'

/** 원본 detail `.seller` 카드. 판매자 프로필은 이번 범위 밖이라 `/my` 스텁으로 보낸다. */
export default function SellerCard({ seller }: { seller: Seller }) {
  return (
    <Link
      to="/my"
      className="flex min-h-[44px] items-center gap-3 rounded-md border border-line bg-surface p-4 transition-shadow hover:shadow-sm"
    >
      <span
        aria-hidden="true"
        className="grid size-11 shrink-0 place-items-center rounded-full bg-soft text-sm font-extrabold text-ink"
      >
        {seller.initials}
      </span>
      {/* 원본 `.seller` — 이름 / ★평점 / 요약이 세 줄로 쌓인다. 한 줄로 밀어넣지 않는다. */}
      <span className="min-w-0 flex-1">
        <strong className="block text-sm font-bold text-ink">{seller.name}</strong>
        <span className="mt-0.5 block text-xs font-extrabold text-green-deep">
          ★ {seller.trustScore}
        </span>
        <span className="mt-0.5 block text-xs text-ink-secondary">{seller.summary}</span>
      </span>
    </Link>
  )
}
