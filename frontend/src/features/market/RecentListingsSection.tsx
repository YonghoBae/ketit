import { useCallback, useEffect, useState } from 'react'
import type { RecentListingItem, RecentListingPage } from '../../api/recentListings'
import { ErrorState } from '../common/AsyncState'
import Button from '../common/Button'
import { Skeleton } from '../common/Skeleton'
import { ApiListingRow } from './ApiListingCard'
import HomeShelf from './HomeShelf'
import { relativeTime } from './relativeTime'

export type RecentListingsLoader = (signal: AbortSignal) => Promise<RecentListingPage>

/**
 * 2행 가로 스크롤 트랙. 실제 목록과 스켈레톤이 같은 문자열을 쓴다 — 스켈레톤만 세로로 쌓으면
 * 약 260px 자리에 870px짜리 뼈대가 섰다가 줄어들며 아래 구획이 튄다.
 */
const trackClass = '-mx-4 grid snap-x grid-flow-col grid-rows-2 gap-x-3 gap-y-4 overflow-x-auto scroll-pl-4 px-4 [grid-auto-columns:85%] [scrollbar-width:none] sm:[grid-auto-columns:47%] md:-mx-6 md:scroll-pl-6 md:px-6 lg:[grid-auto-columns:32%] [&::-webkit-scrollbar]:hidden'

/**
 * `ApiListingRow` 자리. 테두리·안쪽 여백·64px 3:4 포스터가 같아 행 높이가 같고, 글줄은 제목·좌석·
 * 가격·경과 시각 네 줄의 높이를 따른다. 여섯 칸은 호출부(`MarketPage`)가 부르는 `limit`과 같다.
 */
function RecentListingsSkeleton() {
  return (
    <div className={trackClass}>
      <p role="status" className="sr-only">신규 티켓을 불러오는 중이에요.</p>
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} aria-hidden="true" data-testid="recent-skeleton-row" className="flex min-w-0 items-stretch gap-3 rounded-lg border border-line bg-surface p-3">
          <Skeleton className="aspect-[3/4] w-16 shrink-0 self-start rounded-md" />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="flex h-[18.5px] items-center"><Skeleton className="h-3 w-4/5 rounded-sm" /></span>
            <span className="flex h-[17px] items-center"><Skeleton className="h-2.5 w-3/5 rounded-sm" /></span>
            <span className="mt-1 flex h-6 items-center"><Skeleton className="h-4 w-1/2 rounded-sm" /></span>
            <span className="mt-1 flex h-3.5 items-center"><Skeleton className="h-2.5 w-1/4 rounded-sm" /></span>
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * `4분 전`. "적어도 이만큼 지났다"는 뜻이라 각 단계를 내림한다 — 반올림하면 59분 45초가
 * `1시간 전`으로, 36시간이 `2일 전`으로 찍혀 실제보다 더 지난 것처럼 거짓말한다.
 */
/**
 * 신규 티켓 구획. **2행 가로 스크롤**이다 — 티켓링크 `티켓 오픈` 구획과 같은 짜임이고,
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
 * nullable이라는 계약만 지키면 된다. `load === null`이면 스켈레톤도 없이 아무것도 그리지 않는다.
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
  // 응답의 pricedAt(서버가 이 응답 전체를 계산한 시각)을 items와 한 상태에 붙잡는다. 렌더 중에
  // Date.now()를 부르면 리렌더마다 다른 순간을 기준으로 삼게 되어 두 행이 같은 응답인데 서로 다른
  // 시계로 "N분 전"을 계산할 수 있다 — dutch 피드가 pricedAt 하나로 카드 전체 가격을 맞추는 것과
  // 같은 이유로, 이 응답의 모든 행도 pricedAt 하나로 맞춘다.
  //
  // `useShelf`를 쓰지 않는다. 그 훅은 요청 함수가 바뀔 때마다 목록을 비우고 로딩으로 돌아가는데,
  // 이 구획은 탭 복귀마다 다시 부른다 — 약 260px 2행 가로 스크롤 자리에 스켈레톤이 번쩍 뜨고 가로
  // 스크롤 위치도 처음으로 돌아갔다. 그래서 **한 번이라도 받은 뒤에는 새 응답이 올 때까지 보이던
  // 목록을 그대로 둔다.** 뒤에서 도는 재조회가 실패해도 마찬가지다 — 사용자가 부른 조회가 아니라
  // 알릴 것이 없고, 다음 탭 복귀가 다시 부른다.
  const [state, setState] = useState<{
    items: RecentListingItem[]
    pricedAt: number | null
    loaded: boolean
    error: Error | null
  }>({ items: [], pricedAt: null, loaded: false, error: null })
  useEffect(() => {
    if (!load) return
    // 재시도 횟수가 바뀌면 동일한 loader라도 다시 부른다.
    void revision
    const controller = new AbortController()
    load(controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return
        setState({ items: page.items, pricedAt: Date.parse(page.pricedAt), loaded: true, error: null })
      })
      .catch((cause: unknown) => {
        // StrictMode의 두 번째 효과가 첫 요청을 끊는다. 그것을 실패로 그리면 화면이 비어 보인다.
        if (controller.signal.aborted) return
        setState((current) => current.loaded ? current : {
          ...current,
          error: cause instanceof Error ? cause : new Error('목록을 불러오지 못했습니다.'),
        })
      })
    return () => controller.abort()
  }, [load, revision])
  const retryAfterError = () => {
    setState((current) => ({ ...current, error: null }))
    retry()
  }

  if (!load) return null
  const { items, pricedAt, loaded, error } = state
  if (!loaded) {
    if (error) {
      return <ErrorState error={error} title="신규 티켓을 불러오지 못했어요." action={<Button onClick={retryAfterError}>다시 시도</Button>} />
    }
    return <HomeShelf title="신규 티켓" to="/recent" label="최근 등록순 티켓 목록" body={<RecentListingsSkeleton />} />
  }
  if (items.length === 0) return null

  // 제목 줄은 `HomeShelf`가 그린다. 예전에는 여기서 직접 `<h2>`를 그리면서 그 클래스
  // 문자열을 `HomeShelf`에서 글자 하나까지 베껴 왔다 — 타이포를 한 번 바꾸면 세 곳을
  // 고쳐야 했고, 한 곳을 빼먹으면 홈에 제목이 두 크기로 선다.
  //
  // 트랙은 `Carousel`이 아니라 이 구획 고유의 2행 가로 스크롤러라 `body`로 넘긴다.
  return (
    <HomeShelf title="신규 티켓" to="/recent" label="최근 등록순 티켓 목록" body={
      <>
      {/*
        열 방향으로 채운다(`grid-flow-col` + `grid-rows-2`) — 1·2번이 첫 열, 3·4번이 둘째 열이다.
        최신순을 읽는 눈이 위에서 아래로 갔다가 오른쪽으로 넘어가야 순서가 유지된다. 행 방향으로
        채우면 1·2번이 가로로 놓여 "최신 둘"이 좌우로 갈라진다.

        항목 폭은 `grid-auto-columns`로 준다. 모바일 85%는 다음 열을 15% 남겨 잘린 조각을
        보이게 하려는 값이다 — 폭을 100%로 잡으면 넘길 수 있다는 것 자체가 안 보인다.
      */}
      <ul className={trackClass}>
        {items.map((item) => (
          <li key={item.listingId} className="snap-start">
            {/*
              pricedAt은 items와 같은 setState로 들어온다. items가 비어 있으면 위에서 이미 null을
              반환했으므로 여기 도달했다는 것 자체가 pricedAt이 있다는 뜻이다. 그래도 타입을
              속이지 않도록 createdAt으로 안전하게 대체한다(그 경우 "방금 전"이 나오는데, 실제로는
              도달하지 않는 분기다).
            */}
            <ApiListingRow item={item} postedLabel={relativeTime(item.createdAt, pricedAt ?? Date.parse(item.createdAt))} />
          </li>
        ))}
      </ul>
      </>
    } />
  )
}
