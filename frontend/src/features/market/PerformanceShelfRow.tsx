import { Link } from 'react-router'
import type { ShelfPerformance } from '../../api/catalog'
import PosterImage from '../common/PosterImage'
import { RemoveViewedButton } from './RecentViewedControls'
import { HeartButton } from '../my/ui'
import { periodLabel } from './period'
import { viewedAtLabel } from './viewedAtLabel'

/**
 * 찜·최근 본 목록(`PerformanceShelf`)의 한 줄. 왼쪽에 72×96 포스터, 오른쪽에 제목·장르·공연장·
 * 기간·가격, 끝에 하트.
 *
 * <p>마켓·검색의 `PerformanceCard`(포스터가 폭 전체)를 쓰던 때는 412px 폭에서 한 화면에 한두 개만
 * 보였다. 이 두 목록은 "눈여겨본 것을 다시 찾는" 화면이라 포스터보다 한 번에 보이는 개수가
 * 중요하다. `PerformanceCard`에 변형을 두지 않는 이유는 그 부품을 마켓·검색이 공유하기 때문이다.
 *
 * <p>하트는 `WishHeart`가 아니라 그 안의 `HeartButton`을 쓴다. `WishHeart`는 포스터 위에 앉는
 * 부품이라 윤곽을 흰 획으로 그리는데, 흰 행 위에서는 그 윤곽이 사라진다. 비로그인 처리도 필요
 * 없다 — 두 화면 다 `RequireAuth` 안이다.
 *
 * <p>`viewedAt`이 있으면(최근 본 탭) 언제 봤는지를 적는다. 찜 목록은 API에 시각이 없다.
 *
 * <p>`onRemove`가 있으면(최근 본 탭) 오른쪽 위에 ×를 두고 하트를 오른쪽 아래로 내린다
 * (`PERF-VIEW-008`). 둘 다 44px이라 한 줄에 나란히 두면 제목 폭을 88px 넘게 잃고, 포스터 높이(96px)
 * 안에 위아래로 두면 겹치지 않는다.
 */
export default function PerformanceShelfRow({
  item,
  wished,
  onToggleWish,
  onRemove,
  now,
}: {
  item: ShelfPerformance & { viewedAt?: string }
  wished: boolean
  onToggleWish: () => void
  onRemove?: () => void
  now: number
}) {
  const soldOut = item.availableListingCount === 0
  const meta = [item.genre, item.venueName].filter(Boolean).join(' · ')

  return (
    <article className="relative flex gap-3 rounded-md border border-line bg-surface p-3 transition-colors hover:border-green">
      <PosterImage
        src={item.posterUrl}
        alt=""
        width={72}
        height={96}
        className="h-24 w-[72px] shrink-0 rounded-sm bg-soft object-cover"
      />
      <div className="flex min-w-0 flex-1 flex-col">
        {/* 제목 링크가 행 전체를 덮는다(stretched link) — 하트를 링크 안에 중첩하지 않으면서
            링크 이름은 제목 하나로 둔다(`DealCard`와 같은 방식). */}
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink [text-wrap:pretty]">
          <Link
            to={`/performances/${item.id}`}
            className="before:absolute before:inset-0 before:rounded-md focus-visible:outline-none focus-visible:before:outline-2 focus-visible:before:outline-offset-2 focus-visible:before:outline-green-deep"
          >
            {item.title}
          </Link>
        </h3>
        {meta && <p className="mt-0.5 truncate text-xs text-ink-secondary">{meta}</p>}
        <p className="truncate text-xs text-muted">{periodLabel(item.startsOn, item.endsOn)}</p>
        <div className="mt-auto flex flex-wrap items-baseline gap-x-2 gap-y-0.5 pt-1">
          {item.lowestUnitPrice !== null ? (
            <p className="text-base font-extrabold tracking-[-0.03em] text-ink">
              {item.lowestUnitPrice.toLocaleString('ko-KR')}
              <span className="text-xs font-semibold text-muted">원~</span>
            </p>
          ) : (
            <p className="text-sm font-bold text-ink-secondary">{soldOut ? '판매 중인 매물 없음' : '가격 확인'}</p>
          )}
          <p className="text-[11.5px] font-medium text-muted">
            <span>매물 {item.availableListingCount}건</span>
            {item.dutchListingCount > 0 && <> · <span>자동인하 {item.dutchListingCount}건</span></>}
          </p>
        </div>
        {item.viewedAt && (
          <time dateTime={item.viewedAt} className="mt-0.5 text-[11.5px] font-medium text-muted">
            {viewedAtLabel(item.viewedAt, now)}
          </time>
        )}
      </div>
      {/* z-10 — 제목 링크의 stretched ::before 위에 떠 있어야 버튼이 눌린다. */}
      {onRemove ? (
        <div className="relative z-10 -my-1.5 -mr-1.5 flex shrink-0 flex-col justify-between">
          <RemoveViewedButton title={item.title} onRemove={onRemove} />
          <HeartButton title={item.title} active={wished} onToggle={onToggleWish} />
        </div>
      ) : (
        <div className="relative z-10 -mr-1.5 -mt-1.5 shrink-0 self-start">
          <HeartButton title={item.title} active={wished} onToggle={onToggleWish} />
        </div>
      )}
    </article>
  )
}
