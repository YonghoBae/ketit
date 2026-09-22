import { useCallback, useEffect, useMemo, useState } from 'react'
import type { RecentListingItem, RecentListingPage } from '../../api/recentListings'
import { ErrorState } from '../common/AsyncState'
import Button from '../common/Button'
import { ListingListSkeleton } from '../common/Skeleton'
import { ApiListingRow } from './ApiListingCard'
import HomeShelf from './HomeShelf'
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
 * 방금 올라온 매물 구획. **2행 가로 스크롤**이다 — 티켓링크 `티켓 오픈` 구획과 같은 짜임이고,
 * 이 화면이 참고한 시안이 거기다.
 *
 * 세로 5행이었던 것을 바꿨다. 매물 행은 가로로 길어 한 행이 화면 폭을 다 먹는데, 그게 다섯 개
 * 쌓이면 홈의 마지막 구획 하나가 스크롤 절반을 가져간다. 두 행으로 접으면 같은 개수가 화면
 * 하나에 들어오고, 더 보고 싶은 사람은 옆으로 넘긴다.
 *
 * 항목 폭을 화면보다 좁게 잡아 다음 열이 잘려 보이게 한다 — 그 잘린 조각이 "옆에 더 있다"를
 * 말한다. 화살표나 점 표시를 따로 달지 않는 이유다.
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
  const [revision, setRevision] = useState(0)
  const retry = useCallback(() => setRevision((value) => value + 1), [])
  useEffect(() => {
    if (!load) return
    let wasHidden = document.visibilityState === 'hidden'
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        wasHidden = true
      } else if (document.visibilityState === 'visible' && wasHidden) {
        wasHidden = false
        retry()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [load, retry])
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
      signal.throwIfAborted()
      setPricedAt(Date.parse(page.pricedAt))
      return page
    }
  }, [load, revision])
  const { items, loading, error } = useShelf<RecentListingItem>(effectiveLoad)

  if (loading) return <ListingListSkeleton count={6} message="방금 올라온 매물을 불러오는 중이에요." layout="list" />
  if (error) {
    return <ErrorState error={error} title="방금 올라온 매물을 불러오지 못했어요." action={<Button onClick={retry}>다시 시도</Button>} />
  }
  if (items.length === 0) return null

  // 제목 줄은 `HomeShelf`가 그린다. 예전에는 여기서 직접 `<h2>`를 그리면서 그 클래스
  // 문자열을 `HomeShelf`에서 글자 하나까지 베껴 왔다 — 타이포를 한 번 바꾸면 세 곳을
  // 고쳐야 했고, 한 곳을 빼먹으면 홈에 제목이 두 크기로 선다.
  //
  // 트랙은 `Carousel`이 아니라 이 구획 고유의 2행 가로 스크롤러라 `body`로 넘긴다.
  return (
    <HomeShelf title="방금 올라온 매물" to="/recent" label="최근 등록순 매물 목록" body={
      <>
      {/*
        열 방향으로 채운다(`grid-flow-col` + `grid-rows-2`) — 1·2번이 첫 열, 3·4번이 둘째 열이다.
        최신순을 읽는 눈이 위에서 아래로 갔다가 오른쪽으로 넘어가야 순서가 유지된다. 행 방향으로
        채우면 1·2번이 가로로 놓여 "최신 둘"이 좌우로 갈라진다.

        항목 폭은 `grid-auto-columns`로 준다. 모바일 85%는 다음 열을 15% 남겨 잘린 조각을
        보이게 하려는 값이다 — 폭을 100%로 잡으면 넘길 수 있다는 것 자체가 안 보인다.
      */}
      <ul className="-mx-4 grid snap-x grid-flow-col grid-rows-2 gap-x-3 gap-y-4 overflow-x-auto scroll-pl-4 px-4 [grid-auto-columns:85%] [scrollbar-width:none] sm:[grid-auto-columns:47%] md:-mx-6 md:scroll-pl-6 md:px-6 lg:[grid-auto-columns:32%] [&::-webkit-scrollbar]:hidden">
        {items.map((item) => (
          <li key={item.listingId} className="snap-start">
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
      </>
    } />
  )
}
