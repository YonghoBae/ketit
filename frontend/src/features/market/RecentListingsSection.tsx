import { useCallback, useId, useMemo, useState } from 'react'
import type { RecentListingItem, RecentListingPage } from '../../api/recentListings'
import { ErrorState } from '../common/AsyncState'
import Button from '../common/Button'
import { ListingListSkeleton } from '../common/Skeleton'
import { ApiListingRow } from './ApiListingCard'
import { useShelf } from './shelf'

export type RecentListingsLoader = (signal: AbortSignal) => Promise<RecentListingPage>

/**
 * `4분 전`. "적어도 이만큼 지났다"는 뜻이라 각 단계를 내림한다 — 반올림하면 59분 45초가
 * `1시간 전`으로, 36시간이 `2일 전`으로 찍혀 실제보다 더 지난 것처럼 거짓말한다.
 */
export function relativeTime(isoDate: string, now: number) {
  const seconds = Math.max(0, Math.floor((now - Date.parse(isoDate)) / 1000))
  if (seconds < 60) return '방금 전'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}분 전`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}시간 전`
  return `${Math.floor(hours / 24)}일 전`
}

/**
 * 방금 올라온 매물 구획. 다른 세 구획과 달리 가로 캐로셀(`HomeShelf`)이 아니라 세로 리스트다 —
 * 최신순은 위에서 아래로 읽는 게 자연스럽고, 네 구획이 전부 같은 모양이면 리듬이 죽는다.
 *
 * `load`가 `null`이면 아무것도 부르지 않는다. `recent-listings`에는 목업 픽스처가 없다 — 지어낸
 * 값을 데이터인 척 보여줄 수 없어서다(`App.tsx`가 `/search/chat`을 `USE_REAL_API`로 거르는
 * 것과 같은 결. Task 9의 `PopularShelfSection`은 이 게이트가 빠져 있는 채로 남아 있는 known
 * handover item이다). 게이트는 호출부(MarketPage, Task 11)가 `USE_REAL_API`를 보고
 * `load={USE_REAL_API ? loadRecentListings : null}`처럼 결정한다 — 이 컴포넌트는 `load`가
 * nullable이라는 계약만 지키면 된다. `useShelf`가 `load === null`을 이미 "로딩 없이 빈 목록"으로
 * 처리하므로 이 파일에 분기를 더 두지 않는다.
 */
export default function RecentListingsSection({ load }: {
  load: RecentListingsLoader | null
}) {
  const heading = useId()
  const [revision, setRevision] = useState(0)
  const retry = useCallback(() => setRevision((value) => value + 1), [])
  // 응답의 pricedAt(서버가 이 응답 전체를 계산한 시각)을 붙잡는다. useShelf는 items만 주고
  // pricedAt은 버리므로, 여기서 load를 감싸는 김에 같이 읽어 둔다. 렌더 중에 Date.now()를 부르면
  // 리렌더마다 다른 순간을 기준으로 삼게 되어 두 행이 같은 응답인데 서로 다른 시계로 "N분 전"을
  // 계산할 수 있다 — dutch 피드가 pricedAt 하나로 카드 전체 가격을 맞추는 것과 같은 이유로,
  // 이 응답의 모든 행도 pricedAt 하나로 맞춘다.
  const [pricedAt, setPricedAt] = useState<number | null>(null)
  // revision을 의존성에 넣어 재시도할 때마다 새 함수 참조를 주고, useShelf의 effect가 그걸 보고 다시 부른다.
  const effectiveLoad = useMemo(() => {
    if (!load) return null
    return async (signal: AbortSignal) => {
      const page = await load(signal)
      setPricedAt(Date.parse(page.pricedAt))
      return page
    }
  }, [load, revision])
  const { items, loading, error } = useShelf<RecentListingItem>(effectiveLoad)

  if (loading) return <ListingListSkeleton count={5} message="방금 올라온 매물을 불러오는 중이에요." layout="list" />
  if (error) {
    return <ErrorState error={error} title="방금 올라온 매물을 불러오지 못했어요." action={<Button onClick={retry}>다시 시도</Button>} />
  }
  if (items.length === 0) return null

  return (
    <section aria-labelledby={heading} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id={heading} className="text-[26px] font-extrabold leading-tight tracking-[-0.05em] text-ink [text-wrap:balance]">방금 올라온 매물</h2>
      </div>
      <ul className="flex flex-col gap-6">
        {items.map((item) => (
          <li key={item.listingId}>
            {/*
              pricedAt은 items가 채워지기 전에 이미 설정돼 있다 — effectiveLoad가 같은 await
              체인에서 pricedAt을 먼저 기록한 뒤 페이지를 useShelf에 돌려주기 때문이다. items가
              비어 있으면 위에서 이미 null을 반환했으므로 여기 도달했다는 것 자체가 pricedAt이
              있다는 뜻이다. 그래도 타입을 속이지 않도록 createdAt으로 안전하게 대체한다(그 경우
              "방금 전"이 나오는데, 실제로는 도달하지 않는 분기다).
            */}
            <ApiListingRow item={item} postedLabel={relativeTime(item.createdAt, pricedAt ?? Date.parse(item.createdAt))} />
          </li>
        ))}
      </ul>
    </section>
  )
}
