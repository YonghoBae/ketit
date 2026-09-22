import { Link } from 'react-router'
import PosterImage from '../common/PosterImage'
import WishHeart from './WishHeart'
import type { useWishedIds } from './wish'
import type { PopularPerformance } from '../../api/usePopularShelf'

/**
 * 인기 순위 전체보기(`/ranking`)의 한 줄.
 *
 * **홈 선반과 일부러 다른 모양이다.** 홈은 가로 포스터 캐러셀이라 "훑어보기"에 맞고, 이
 * 화면은 순위를 위에서 아래로 "비교"하는 곳이다. 같은 카드를 격자로만 바꿔 놓으면
 * 전체보기가 더 주는 것이 없다.
 *
 * **순위 번호가 포스터 밖 왼쪽 열에 선다.** 포스터 위에 얹으면 대비가 포스터 색에 좌우되고,
 * 무엇보다 이 화면에서 가장 먼저 읽혀야 할 것이 번호다. 홈 선반은 포스터 위에 그라디언트를
 * 깔아 해결해 두었지만 여기서는 자리를 주는 편이 낫다 — 세로로 훑을 때 번호가 한 열에
 * 정렬되면 순위표로 읽힌다.
 *
 * 카드 골격은 `자동인하 티켓`·`신규 티켓` 행과 같다(좌측 썸네일 + 오른쪽 정보 열).
 */
export default function RankingRow({ rank, item, wish }: {
  rank: number
  item: PopularPerformance
  wish: ReturnType<typeof useWishedIds>
}) {
  // 장르와 공연장은 한 줄에 모은다. 둘 다 없는 공연이 있어 빈 가운뎃점이 남지 않게 거른다.
  const subtitle = [item.genre, item.venueName].filter(Boolean).join(' · ')

  return (
    <li className="relative">
      <Link
        to={`/performances/${item.performanceId}`}
        className="flex min-w-0 items-stretch gap-3 rounded-lg border border-line bg-surface p-3 text-ink transition-[border-color,transform] hover:-translate-y-0.5 hover:border-green focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-deep"
      >
        {/* 번호 열. 두 자리(10~20위)도 폭이 흔들리지 않게 최소 폭을 준다. */}
        <span aria-label={`${rank}위`} className="w-6 shrink-0 self-center text-center text-[19px] font-extrabold leading-none tracking-[-0.045em] tabular-nums text-ink">
          {rank}
        </span>
        <PosterImage src={item.posterUrl} alt="" width={120} height={160} className="aspect-[3/4] w-16 shrink-0 self-start rounded-md bg-soft object-cover" />
        <div className="flex min-w-0 flex-1 flex-col">
          {/* 찜 버튼이 오른쪽 위에 겹치므로 제목 줄에 자리를 비워 둔다. */}
          <h3 className="line-clamp-2 break-words pr-8 text-[13px] font-medium leading-[1.42] text-ink-secondary [overflow-wrap:anywhere]">{item.title}</h3>
          {subtitle && <p className="line-clamp-1 break-words text-[11.5px] text-muted [overflow-wrap:anywhere]">{subtitle}</p>}
          {/* 순위에 오르려면 거래 가능한 매물이 하나 이상 있어야 하므로(`PERF-VIEW-002`)
              이 화면에는 "매물 없음" 상태가 오지 않는다. 그래서 가격 분기를 두지 않는다. */}
          <p className="mt-1 text-[19px] font-extrabold leading-tight tracking-[-0.045em] tabular-nums">
            {item.lowestUnitPrice.toLocaleString('ko-KR')}
            <span className="text-xs font-semibold text-muted">원~</span>
          </p>
          <p className="mt-0.5 text-[11.5px] font-medium text-muted">
            <span>매물 {item.listingCount}건</span>
            {item.dutchListingCount > 0 && <> · <span>자동인하 {item.dutchListingCount}건</span></>}
          </p>
        </div>
      </Link>
      <WishHeart
        performanceId={item.performanceId}
        title={item.title}
        signedIn={wish.signedIn}
        wished={wish.isWished(item.performanceId)}
        onToggle={wish.toggle}
      />
    </li>
  )
}
