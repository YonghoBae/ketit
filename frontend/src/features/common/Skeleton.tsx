/**
 * 불러오는 동안 **나올 모양 그대로** 자리를 잡아 둔다. 표면은 daisyUI 5의 `skeleton`이다.
 *
 * <p>글자 한 줄("불러오는 중이에요")만 보여주면 그 자리에 무엇이 올지 알 수 없고, 결과가
 * 오는 순간 레이아웃이 튄다. 챗봇은 모델 응답을 최대 6초 기다리므로(`SRCH-BOT-017`) 그동안
 * 화면이 멈춘 것처럼 보이는 것이 특히 나쁘다.
 *
 * <p>읽어 주는 것은 하나로 모은다 — 뼈대는 `aria-hidden`이고 상태 문구만 `role="status"`로
 * 남긴다. 뼈대마다 읽으면 같은 말이 여러 번 들린다.
 */
export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`skeleton block ${className}`} />
}

/** 매물 카드(가로형) 자리. `ApiListingCard compact`와 같은 비율로 잡는다. */
export function ListingCardSkeleton() {
  return (
    <div className="flex gap-3 rounded-md bg-surface p-3">
      <Skeleton className="h-[100px] w-24 shrink-0 rounded-sm" />
      <div className="flex min-w-0 flex-1 flex-col gap-2 py-0.5">
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-3 w-3/5" />
        <Skeleton className="h-3 w-2/5" />
        <Skeleton className="mt-auto h-5 w-1/2" />
      </div>
    </div>
  )
}

/**
 * 목록 자리. `count`만큼 카드 뼈대를 둔다.
 *
 * 기본값 `layout="grid"`는 `sm` 이상에서 2~4열로 펼치는 화면(`ApiSearchPage` 등)이 쓰는 모양이라 그대로 둔다. `layout="list"`는 모든 폭에서 세로
 * 한 줄로 쌓는 화면(`RankingPage`처럼 캐로셀·그리드가 아닌 목록)을 위한 것이다 —
 * 실제 목록이 항상 `flex flex-col`인데 스켈레톤만 태블릿 이상에서 그리드로 펼치면, 데이터가
 * 오는 순간 열이 줄어들며 레이아웃이 튄다.
 */
export function ListingListSkeleton({ count = 4, message = '매물을 불러오는 중이에요.', layout = 'grid' }: {
  count?: number
  message?: string
  layout?: 'grid' | 'list'
}) {
  return (
    <div className={layout === 'list' ? 'flex flex-col gap-6' : 'flex flex-col gap-6 sm:grid sm:grid-cols-2 lg:grid-cols-4'}>
      <p role="status" className="sr-only">{message}</p>
      {Array.from({ length: count }, (_, index) => <ListingCardSkeleton key={index} />)}
    </div>
  )
}

/** 공연 카드(세로형) 자리. `PerformanceCard`와 같은 비율·줄 수로 잡는다. */
export function PerformanceCardSkeleton() {
  return (
    <div className="flex flex-col">
      <Skeleton className="aspect-[3/4] w-full rounded-md" />
      <Skeleton className="mt-2.5 h-3.5 w-4/5 rounded-sm" />
      <Skeleton className="mt-1.5 h-3.5 w-3/5 rounded-sm" />
      <Skeleton className="mt-2 h-5 w-1/2 rounded-sm" />
      <Skeleton className="mt-1.5 h-3 w-2/5 rounded-sm" />
    </div>
  )
}

/**
 * 찜·최근 본 목록(`PerformanceShelf`)의 행 자리. `PerformanceShelfRow`와 같은 72×96 포스터와
 * 줄 수로 잡고, 실제 목록처럼 모바일 한 줄·`md` 두 열이다.
 */
export function PerformanceRowListSkeleton({ count = 4, message = '공연을 불러오는 중이에요.' }: {
  count?: number
  message?: string
}) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <p role="status" className="sr-only">{message}</p>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} aria-hidden="true" className="flex gap-3 rounded-md border border-line bg-surface p-3">
          <Skeleton className="h-24 w-[72px] shrink-0 rounded-sm" />
          <div className="flex min-w-0 flex-1 flex-col gap-2 py-0.5">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
            <Skeleton className="mt-auto h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * 가로 선반 자리. 포스터 카드가 옆으로 이어지는 구획(인기 순위)이 쓴다.
 *
 * `ListingListSkeleton`을 쓰면 안 된다 — 그쪽은 포스터가 왼쪽에 붙는 **가로형 매물 행**이라,
 * 세로 포스터 카드가 나올 자리에 전혀 다른 모양이 떴다가 바뀐다.
 */
export function PerformanceShelfSkeleton({ count = 3, message = '공연을 불러오는 중이에요.' }: {
  count?: number
  message?: string
}) {
  return (
    <div className="flex gap-3 overflow-hidden">
      <p role="status" className="sr-only">{message}</p>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} aria-hidden="true" className="w-[9.5rem] shrink-0 sm:w-[11rem]">
          <PerformanceCardSkeleton />
        </div>
      ))}
    </div>
  )
}
