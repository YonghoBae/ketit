import { performanceTitle } from './performanceTitle'
import { Link } from 'react-router'
import { won } from '../../data/mockData'
import PosterImage from '../common/PosterImage'

/**
 * 마켓·검색 목록의 한 칸. 단위는 매물이 아니라 공연이다.
 *
 * 같은 공연의 매물이 카드 열 장으로 늘어서던 화면을 공연 한 장으로 접고, 실제 매물은 공연
 * 상세에서 연다(PERF-BROWSE-002). 공연은 검색 필터가 아니라 진입점이라는 `SRCH-FLT-001`의
 * 판단이 그대로 화면 구조가 된 것이다.
 */
export type PerformanceCardData = {
  id: string | number
  title: string
  genre: string | null
  venueName: string | null
  posterUrl: string | null
  periodLabel: string | null
  availableListingCount: number
  /** NORMAL 매물이 없으면 null. 0이나 정가로 대체하지 않는다(PERF-BROWSE-001). */
  lowestNormalPrice: number | null
  dutchListingCount: number
}

export default function PerformanceCard({ item, to }: { item: PerformanceCardData; to: string }) {
  const soldOut = item.availableListingCount === 0

  return (
    <Link
      to={to}
      className="group flex min-w-0 self-start flex-col overflow-hidden rounded-md border border-line bg-surface transition-[border-color,transform] hover:-translate-y-0.5 hover:border-green focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-deep"
    >
      <PosterImage
          src={item.posterUrl}
          alt=""
          width={320}
          height={440}
          className="aspect-[2/3] w-full bg-soft object-contain"
      />
      <div className="flex min-w-0 flex-col p-3">
        {/* 두 줄에서 자른다. 하트를 피해 오른쪽 여백을 주자 긴 공연명이 네 줄까지 늘어져
            카드 높이가 제목 길이에 끌려다녔다. */}
        <h3 className="line-clamp-2 text-sm font-bold leading-5 text-ink sm:text-base">{performanceTitle(item.title, item.venueName)}</h3>
        <p className="mt-1 line-clamp-2 text-xs leading-4 text-ink-secondary">
          {[item.venueName, item.periodLabel].filter(Boolean).join(' · ') || '공연장 정보 없음'}
        </p>
        <div className="mt-2">
          {item.lowestNormalPrice !== null ? (
            <p className="text-lg font-bold text-ink">
              {won(item.lowestNormalPrice)}
              <span className="ml-1 text-xs font-normal text-ink-secondary">부터</span>
            </p>
          ) : (
            <p className="text-lg font-bold text-ink-secondary">
              {soldOut ? '판매 중인 매물 없음' : item.dutchListingCount > 0 ? '가격 변동 중' : '가격 확인'}
            </p>
          )}
        </div>
        <div className="mt-2 flex flex-wrap gap-1 border-t border-line-subtle pt-2">
          <span className="rounded-sm bg-soft px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary">매물 {item.availableListingCount}건</span>
          {item.dutchListingCount > 0 && <span className="rounded-sm bg-orange-soft px-1.5 py-0.5 text-[11px] font-medium text-ink">자동인하 {item.dutchListingCount}건</span>}
        </div>
      </div>
    </Link>
  )
}
