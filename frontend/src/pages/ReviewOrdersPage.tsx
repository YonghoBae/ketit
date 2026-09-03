import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../api/client'
import { LoadingState } from '../features/common/AsyncState'
import Button from '../features/common/Button'
import { cardClass, EmptyNote } from '../features/my/ui'
import { ReviewError, ReviewPreviewNotice } from '../features/reviews/ReviewFeedback'
import { hasKnownReview, reviewWorkspace } from '../features/reviews/workspace'
import { useReviewResource, useReviewToken } from '../features/reviews/useReviewResource'

export default function ReviewOrdersPage() {
  const token = useReviewToken()
  return <Orders key={token} token={token} />
}
function Orders({ token }: { token: string | null }) {
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined])
  const cursor = cursors[cursors.length - 1]
  const request = useCallback(async () => {
    if (!token) throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.')
    const page = await reviewWorkspace.orders(token, cursor)
    if (page.hasNext && (!page.nextCursor || cursors.includes(page.nextCursor))) throw new Error('페이지 정보를 확인할 수 없습니다.')
    return page
  }, [token, cursor, cursors])
  const { data, loading, error, reload } = useReviewResource(`${token}:${cursor}`, request)
  const orders = data?.items.filter(order => order.status === 'CONFIRMED') ?? []
  return <div className="mx-auto grid w-full max-w-3xl gap-4 px-4 py-6"><h1 className="text-2xl font-extrabold">확정 주문 · 거래 리뷰</h1><ReviewPreviewNotice /><p className="text-sm">구매확정된 주문에 한 번만 리뷰를 남길 수 있습니다.</p>
    {loading && <LoadingState />}{!!error && <ReviewError error={error} retry={() => void reload()} />}
    {data && orders.length === 0 && <EmptyNote action={{ label: '구매 내역', to: '/my/purchases' }}>이 페이지에 확정 주문이 없습니다.</EmptyNote>}
    {token && orders.map(order => <article key={order.id} className={`${cardClass} grid gap-2`}><h2 className="break-words font-bold">{order.listing.performanceTitle}</h2><p className="text-sm">주문 #{order.id} · 구매확정</p>{hasKnownReview(token, order.id) ? <p>리뷰 작성 완료</p> : <Link className="inline-flex min-h-11 items-center font-bold text-green-deep" to={`/trade/${order.id}/review`}>리뷰 작성</Link>}<Link className="inline-flex min-h-11 items-center text-sm" to={`/users/${order.sellerId}/reviews`}>판매자 리뷰 보기</Link></article>)}
    <nav aria-label="확정 주문 페이지" className="flex gap-3"><Button variant="secondary" disabled={loading || cursors.length === 1} onClick={() => setCursors(old => old.slice(0, -1))}>이전 페이지</Button><Button variant="secondary" disabled={loading || !data?.hasNext} onClick={() => { if (data?.nextCursor) setCursors(old => [...old, data.nextCursor!]) }}>다음 페이지</Button></nav>
  </div>
}
