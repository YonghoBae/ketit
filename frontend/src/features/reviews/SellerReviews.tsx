import { useCallback, useState } from 'react'
import { reviewWorkspace } from './workspace'
import { useReviewResource } from './useReviewResource'
import { ReviewError } from './ReviewFeedback'
import { LoadingState } from '../common/AsyncState'
import Button from '../common/Button'
import { cardClass, EmptyNote } from '../my/ui'

/** 평균 평점은 서버 값을 그대로 받되 소수 한 자리로 맞춘다 — `4.333333 / 5`가 그대로 나왔다. */
const scoreFormat = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export default function SellerReviews({ sellerId }: { sellerId: number }) {
  return <ReviewPages key={sellerId} sellerId={sellerId} />
}
function ReviewPages({ sellerId }: { sellerId: number }) {
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined])
  const cursor = cursors[cursors.length - 1]
  const request = useCallback(async () => {
    const [seller, page] = await Promise.all([reviewWorkspace.seller(sellerId), reviewWorkspace.list(sellerId, cursor)])
    if (page.hasNext && (!page.nextCursor || cursors.includes(page.nextCursor))) throw new Error('페이지 정보를 확인할 수 없습니다. 첫 페이지부터 다시 조회해주세요.')
    return { seller, page }
  }, [sellerId, cursor, cursors])
  const { data, loading, error, reload } = useReviewResource(`${sellerId}:${cursor ?? ''}`, request)
  return <section className="grid gap-4" aria-label="판매자 리뷰">
    {loading && <LoadingState message="판매자와 리뷰를 불러오는 중이에요." />}
    {!!error && <ReviewError error={error} retry={() => void reload()} />}
    {data && <>
      <div className={`${cardClass} grid gap-2`}><h2 className="break-all text-lg font-bold">{data.seller.nickname}님의 거래 리뷰</h2><p>평점 {data.page.reviewScore === null ? '평가 없음' : `${scoreFormat.format(data.page.reviewScore)} / 5`} · 리뷰 {data.page.reviewCount}개</p><p>Encore Vibe {data.seller.encoreVibeScore} / 100</p>{/* ACC-VIBE-001: 50에서 시작해 리뷰 한 건마다 그 점수만큼 고정폭으로 오르내린다. 평균인 평점과는 별개다. */}<p className="text-xs text-ink-secondary">리뷰가 달릴 때마다 오르내리는 판매자 평판 지수예요. 50점에서 시작하고 평점과는 따로 계산돼요.</p></div>
      {data.page.items.length === 0 && <EmptyNote>아직 받은 리뷰가 없습니다.</EmptyNote>}
      {data.page.items.map(review => <article key={review.id} className={`${cardClass} grid gap-2`}><h3 className="break-all font-bold">{review.reviewerNickname}</h3><p aria-label={`평점 ${review.score}점`}>{'★'.repeat(Math.max(0, Math.min(5, Math.floor(review.score))))} · {review.score} / 5</p>{review.comment ? <p className="whitespace-pre-wrap break-words text-sm">{review.comment}</p> : <p className="text-sm text-ink-secondary">작성된 내용이 없습니다.</p>}<time className="text-xs text-ink-secondary" dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })}</time></article>)}
    </>}
    <nav aria-label="리뷰 페이지" className="flex flex-wrap items-center gap-3"><Button variant="secondary" disabled={loading || cursors.length === 1} onClick={() => setCursors(old => old.slice(0, -1))}>이전 페이지</Button><span>{cursors.length}페이지</span><Button variant="secondary" disabled={loading || !data?.page.hasNext} onClick={() => { if (data?.page.nextCursor) setCursors(old => [...old, data.page.nextCursor!]) }}>다음 페이지</Button></nav>
  </section>
}
