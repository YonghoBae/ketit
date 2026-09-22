import { Link } from 'react-router'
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
  /**
   * 더치 현재가를 포함한 조회 시각의 최저가(PERF-BROWSE-001). 매물이 0건일 때만 null이다.
   * 예전에는 NORMAL 최저가만 적어서 더치만 있는 공연이 `가격 변동 중`으로 나왔다 — 지금
   * 얼마에 살 수 있는지를 답하지 못하는 카드였다.
   */
  lowestUnitPrice: number | null
  dutchListingCount: number
}

export default function PerformanceCard({ item, to, rank }: { item: PerformanceCardData; to: string; rank?: number }) {
  const soldOut = item.availableListingCount === 0

  return (
    <Link
      to={to}
      className="group flex min-w-0 self-start flex-col overflow-hidden rounded-md border border-line bg-surface transition-[border-color,transform] hover:-translate-y-0.5 hover:border-green focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-deep"
    >
      <div className="relative">
        <PosterImage
            src={item.posterUrl}
            alt=""
            width={320}
            height={440}
            className="aspect-[3/4] w-full bg-soft object-cover"
        />
        {rank !== undefined && (
          // KOPIS 포스터는 밝기가 제각각이라 흰 숫자만 얹으면 밝은 포스터에서 사라진다.
          // 폭 전체에 걸친 그라디언트로 바탕을 먼저 어둡게 깔아 어떤 포스터에서도 읽히게 한다.
          <div className="absolute inset-x-0 bottom-0 flex items-end bg-gradient-to-t from-black/75 to-transparent px-2 pb-1.5 pt-7">
            {/* 숫자만 있으면 스크린리더가 포스터 위의 "1"을 뜻 없이 읽고, 테스트도 화면의
                다른 "1"과 구별하지 못한다. 이름을 줘서 둘 다 해결한다. */}
            <span aria-label={`${rank}위`} className="text-lg font-extrabold leading-none text-white tabular-nums">{rank}</span>
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-col p-3">
        {/* 가격이 카드에서 가장 커야 한다 — 최저가부터 훑는 화면이라 제목은 보조 정보다.
            공연장이 따로 줄을 갖지 않으니 [부산] 같은 접미사를 지우면 안 된다 —
            performanceTitle()은 쓰지 않고 원문 제목을 그대로 보여준다.
            두 줄에서 자르고, 한 줄짜리 제목도 카드가 들쭉날쭉하지 않게 두 줄 높이를 예약해 둔다. */}
        <h3 className="line-clamp-2 min-h-[37px] text-[13px] font-medium leading-[1.42] tracking-[-0.02em] text-ink-secondary [text-wrap:pretty]">{item.title}</h3>
        <div className="mt-1.5">
          {item.lowestUnitPrice !== null ? (
            // won()은 "원"까지 문자열에 굳혀서, 그걸 쓰면 접미사만 옅게 따로 칠할 수 없다.
            // 숫자만 직접 포맷하고 "원~"을 별도 span으로 붙인다.
            <p className="text-[19px] font-extrabold leading-none tracking-[-0.045em] text-ink">
              {item.lowestUnitPrice.toLocaleString('ko-KR')}
              <span className="text-xs font-semibold text-muted">원~</span>
            </p>
          ) : (
            <p className="text-[19px] font-extrabold leading-none tracking-[-0.045em] text-ink-secondary">
              {soldOut ? '판매 중인 매물 없음' : '가격 확인'}
            </p>
          )}
        </div>
        <p className="mt-1.5 text-[11.5px] font-medium text-muted">
          <span>매물 {item.availableListingCount}건</span>
          {item.dutchListingCount > 0 && <> · <span>자동인하 {item.dutchListingCount}건</span></>}
        </p>
      </div>
    </Link>
  )
}
