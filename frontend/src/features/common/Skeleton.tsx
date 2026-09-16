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

/** 목록 자리. `count`만큼 카드 뼈대를 둔다. */
export function ListingListSkeleton({ count = 4, message = '매물을 불러오는 중이에요.' }: {
  count?: number
  message?: string
}) {
  return (
    <div className="flex flex-col gap-6 sm:grid sm:grid-cols-2 lg:grid-cols-4">
      <p role="status" className="sr-only">{message}</p>
      {Array.from({ length: count }, (_, index) => <ListingCardSkeleton key={index} />)}
    </div>
  )
}
