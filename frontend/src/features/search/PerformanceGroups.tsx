import { useState } from 'react'
import { Link } from 'react-router'
import { won } from '../../data/mockData'
import PosterImage from '../common/PosterImage'
import ApiListingCard from '../market/ApiListingCard'
import { periodLabel } from '../market/period'
import { performanceTitle } from '../market/performanceTitle'
import { GROUP_PREVIEW, type PerformanceGroup } from './groupByPerformance'

/**
 * 검색 결과의 공연별 보기. 서버 응답 단위는 매물 그대로이고 화면만 묶는다.
 *
 * `hasMore`는 서버에 다음 페이지가 남았는지다. 남았으면 어느 공연이든 뒤 페이지에 매물이 더
 * 있을 수 있어, 받은 개수를 전부처럼 적지 않고 `N건 이상`이라고 적는다.
 */
export default function PerformanceGroups({ groups, hasMore }: { groups: PerformanceGroup[]; hasMore: boolean }) {
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      {/* 키가 공연 id라 `더 보기`로 목록이 늘어도 펼침 상태가 그대로 남는다. */}
      {groups.map((group) => <GroupCard key={group.performanceId} group={group} hasMore={hasMore} />)}
    </div>
  )
}

function GroupCard({ group, hasMore }: { group: PerformanceGroup; hasMore: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const first = group.items[0]
  const { performance } = first
  const hidden = group.items.length - GROUP_PREVIEW
  const shown = expanded ? group.items : group.items.slice(0, GROUP_PREVIEW)
  const sessions = performance.sessionCount > 1 ? ` · ${performance.sessionCount}회차` : ''
  const listId = `performance-group-${group.performanceId}`
  // 뒤 페이지가 남았을 때 한 건뿐인 묶음은 건수를 적지 않는다. 바로 아래 카드 한 장이 이미
  // 그 말을 하고, `1건 이상`은 결과 대부분이 한 건짜리인 검색(개발 데이터 `콘서트` 40건 중
  // 39공연)에서 카드마다 같은 말을 되풀이할 뿐이다.
  const received = group.items.length.toLocaleString('ko-KR')
  const count = !hasMore ? `매물 ${received}건` : group.items.length > 1 ? `매물 ${received}건 이상` : null

  return (
    <article aria-labelledby={`${listId}-title`}
      className="flex min-w-0 flex-col overflow-hidden rounded-md border border-line bg-surface shadow-sm">
      <Link to={`/performances/${group.performanceId}`}
        className="flex min-w-0 gap-3 p-4 transition-colors duration-200 ease-out hover:bg-soft">
        <PosterImage src={performance.posterUrl} alt="" width={120} height={160}
          className="aspect-[3/4] w-16 shrink-0 self-start rounded-sm bg-soft object-cover" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 id={`${listId}-title`} className="line-clamp-2 text-base font-bold text-ink [overflow-wrap:anywhere]">
            {performanceTitle(performance.title, performance.venueName)}
          </h3>
          <p className="truncate text-xs text-ink-secondary">{performance.venueName}</p>
          <p className="truncate text-xs text-ink-secondary">{periodLabel(performance.startsOn, performance.endsOn)}{sessions}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2 tabular-nums">
            {/* 카드와 같은 값이다 — 더치는 조회 시각 계산가(`unitPrice`). */}
            <strong className="text-lg font-extrabold text-ink">최저 {won(first.unitPrice)}</strong>
            {count && <span className="text-xs font-semibold text-ink-secondary">{count}</span>}
          </p>
        </div>
        <span aria-hidden="true" className="self-center text-lg text-ink-secondary">›</span>
      </Link>
      <div id={listId} className="flex flex-col gap-2 border-t border-line bg-soft p-3">
        {shown.map((item) => <ApiListingCard key={item.listingId} item={item} withinPerformance />)}
        {hidden > 0 && (
          <button type="button" aria-expanded={expanded} aria-controls={listId} onClick={() => setExpanded((open) => !open)}
            className="min-h-11 rounded-md text-sm font-bold text-ink transition-colors duration-200 ease-out hover:bg-surface">
            {expanded ? '접기' : `이 공연 매물 ${hidden.toLocaleString('ko-KR')}건 더 보기`}
          </button>
        )}
      </div>
    </article>
  )
}
