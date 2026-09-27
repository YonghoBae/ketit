import { useCallback, useState } from 'react'
import { reviewWorkspace } from './workspace'
import { useReviewResource } from './useReviewResource'
import { ReviewError } from './ReviewFeedback'
import { LoadingState } from '../common/AsyncState'
import Button from '../common/Button'
import { cardClass, EmptyNote } from '../my/ui'
import VibeCard from '../profile/VibeCard'

/** 평균 평점은 서버 값을 그대로 받되 소수 한 자리로 맞춘다 — `4.333333 / 5`가 그대로 나왔다. */
const scoreFormat = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/**
 * `showSummary`가 거짓이면 판매자 요약(닉네임·평점·Vibe)을 그리지 않고 `받은 리뷰 N개` 제목만 둔다.
 * 공개 프로필은 바로 위 카드가 같은 값을 이미 보여 줘 두 번 찍혔다. 요약이 없는 리뷰 화면
 * (공개 리뷰·MY 받은 리뷰·리뷰 작성 완료)은 기본값대로 요약을 둔다.
 */
export default function SellerReviews({ sellerId, showSummary = true }: { sellerId: number; showSummary?: boolean }) {
  return <ReviewPages key={sellerId} sellerId={sellerId} showSummary={showSummary} />
}
function ReviewPages({ sellerId, showSummary }: { sellerId: number; showSummary: boolean }) {
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined])
  const cursor = cursors[cursors.length - 1]
  const request = useCallback(async () => {
    const [seller, page] = await Promise.all([showSummary ? reviewWorkspace.seller(sellerId) : null, reviewWorkspace.list(sellerId, cursor)])
    if (page.hasNext && (!page.nextCursor || cursors.includes(page.nextCursor))) throw new Error('페이지 정보를 확인할 수 없습니다. 첫 페이지부터 다시 조회해주세요.')
    return { seller, page }
  }, [sellerId, cursor, cursors, showSummary])
  const { data, loading, error, reload } = useReviewResource(`${sellerId}:${cursor ?? ''}`, request)
  return <section className="grid gap-4" aria-label="판매자 리뷰">
    {loading && <LoadingState message="판매자와 리뷰를 불러오는 중이에요." />}
    {!!error && <ReviewError error={error} retry={() => void reload()} />}
    {data && <>
      {data.seller ? <>
        <div className={`${cardClass} grid gap-1`}><h2 className="break-all text-lg font-bold">{data.seller.nickname}님의 거래 리뷰</h2><p>평점 {data.page.reviewScore === null ? '평가 없음' : `${scoreFormat.format(data.page.reviewScore)} / 5`} · 리뷰 {data.page.reviewCount}개</p></div>
        <VibeCard score={data.seller.encoreVibeScore} />
      </> : <h2 className="text-base font-extrabold">받은 리뷰 {data.page.reviewCount}개</h2>}
      {data.page.items.length === 0 && <EmptyNote>첫 거래 리뷰를 기다리고 있어요.</EmptyNote>}
      {data.page.items.map(review => <article key={review.id} className={`${cardClass} grid gap-2`}><h3 className="break-all font-bold">{review.reviewerNickname}</h3><p aria-label={`평점 ${review.score}점`}>{'★'.repeat(Math.max(0, Math.min(5, Math.floor(review.score))))} · {review.score} / 5</p>{review.comment ? <p className="whitespace-pre-wrap break-words text-sm">{review.comment}</p> : <p className="text-sm text-ink-secondary">작성된 내용이 없습니다.</p>}<time className="text-xs text-ink-secondary" dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })}</time></article>)}
    </>}
    {/* 첫 페이지에 다음도 없으면 옮겨 갈 곳이 없다 — 눌리지 않는 버튼 둘을 남기지 않는다. */}
    {(cursors.length > 1 || !!data?.page.hasNext) && <nav aria-label="리뷰 페이지" className="flex flex-wrap items-center gap-3"><Button variant="secondary" disabled={loading || cursors.length === 1} onClick={() => setCursors(old => old.slice(0, -1))}>이전 페이지</Button><span>{cursors.length}페이지</span><Button variant="secondary" disabled={loading || !data?.page.hasNext} onClick={() => { if (data?.page.nextCursor) setCursors(old => [...old, data.page.nextCursor!]) }}>다음 페이지</Button></nav>}
  </section>
}
