import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../api/client'
import type { ReviewOrder } from '../api/reviews'
import Button from '../features/common/Button'
import { LoadingState } from '../features/common/AsyncState'
import CharCounter from '../features/common/CharCounter'
import { limitText } from '../features/common/textLength'
import { cardClass } from '../features/my/ui'
import { sessionShort } from '../features/common/datetime'
import SellerReviews from '../features/reviews/SellerReviews'
import { ReviewError } from '../features/reviews/ReviewFeedback'
import { hasKnownReview, rememberReview, reviewWorkspace } from '../features/reviews/workspace'
import { useReviewResource, useReviewToken } from '../features/reviews/useReviewResource'

/**
 * 무엇에 대한 리뷰인지 폼 위에 한 줄로 보여 준다. 주문 상세는 공연 id와 판매자 id만 주므로
 * 제목·닉네임은 따로 읽고, 실패하면 그 칸만 뺀다 — 리뷰 작성 자체를 막을 이유는 아니다.
 */
function ReviewTarget({ order }: { order: ReviewOrder }) {
  const performanceId = order.listing?.performanceId
  const [title, setTitle] = useState<string | null | undefined>(performanceId ? undefined : null)
  const [nickname, setNickname] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    let active = true
    if (performanceId) reviewWorkspace.performance(performanceId).then(value => { if (active) setTitle(value.title) }, () => { if (active) setTitle(null) })
    reviewWorkspace.seller(order.sellerId).then(value => { if (active) setNickname(value.nickname) }, () => { if (active) setNickname(null) })
    return () => { active = false }
  }, [performanceId, order.sellerId])
  if (title === undefined || nickname === undefined) return <p className={`${cardClass} text-sm text-ink-secondary`}>거래 정보를 불러오는 중이에요.</p>
  const parts = [title, order.listing ? sessionShort(order.listing.sessionStartsAt) : null, nickname ? `판매자 ${nickname}` : null].filter(Boolean)
  if (!parts.length) return null
  return <p className={`${cardClass} break-words text-sm [overflow-wrap:anywhere]`}><span className="font-bold">리뷰 대상</span> · {parts.join(' · ')}</p>
}

function ReviewForm({ order, token, reload }: { order: ReviewOrder; token: string; reload: () => void }) {
  const [score, setScore] = useState(0)
  const [comment, setComment] = useState('')
  const [validation, setValidation] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [complete, setComplete] = useState(hasKnownReview(token, order.id))
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const pending = useRef(false)
  const active = useRef(true)
  useEffect(() => { active.current = true; return () => { active.current = false } }, [])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending.current || complete || uncertain) return
    setValidation(''); setError(null)
    if (!Number.isInteger(score) || score < 1 || score > 5) { setValidation('평점을 1~5점 중 선택해주세요.'); return }
    const trimmed = comment.trim()
    if (trimmed.length > 1000) { setValidation('리뷰 내용은 1000자까지 입력할 수 있습니다.'); return }
    pending.current = true; setBusy(true)
    try {
      // Recheck buyer and state immediately before writing; server remains authoritative.
      const [me, latest] = await Promise.all([reviewWorkspace.me(token), reviewWorkspace.order(token, order.id)])
      if (latest.buyerId !== me.id) throw new ApiError(403, 'FORBIDDEN', '주문의 구매자만 리뷰를 작성할 수 있습니다.')
      if (latest.status !== 'CONFIRMED') throw new ApiError(409, 'ORDER_NOT_REVIEWABLE', '확정된 주문에만 리뷰를 작성할 수 있습니다.')
      if (!active.current) return
      await reviewWorkspace.create(token, order.id, { score, ...(trimmed ? { comment: trimmed } : {}) })
      rememberReview(token, order.id)
      if (active.current) setComplete(true)
    } catch (caught) {
      if (!active.current) return
      if (caught instanceof ApiError && caught.code === 'REVIEW_ALREADY_EXISTS') { rememberReview(token, order.id); setComplete(true); setError(caught) }
      else if (caught instanceof ApiError && caught.status === 422) setValidation(caught.fieldMessage('comment') ?? caught.fieldMessage('score') ?? caught.userMessage)
      else { setError(caught); setUncertain(true) }
    } finally { pending.current = false; if (active.current) setBusy(false) }
  }
  if (complete) return <div className="grid gap-4"><p role="status" className={cardClass}>{error ? '이미 작성된 리뷰가 있습니다.' : '리뷰 작성이 완료되었습니다.'}</p><p className="text-sm">리뷰는 수정하거나 삭제할 수 없습니다.</p><SellerReviews sellerId={order.sellerId} /><Link className="inline-flex min-h-11 items-center font-bold text-brand-green" to={`/users/${order.sellerId}/reviews`}>판매자 리뷰 전체 보기</Link></div>
  if (uncertain) return <div className="grid gap-3"><ReviewError error={error} retry={reload} /><p className="text-sm">요청을 자동으로 다시 보내지 않습니다. 주문을 다시 조회한 후 확인해주세요.</p></div>
  return <form className={`${cardClass} grid gap-5`} onSubmit={event => void submit(event)}>
    <fieldset disabled={busy} aria-describedby={validation ? 'review-validation' : undefined}><legend className="mb-2 font-bold">거래 평점 (필수)</legend><div className="flex flex-wrap gap-2">{[1, 2, 3, 4, 5].map(value => <label key={value} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-md border px-3 ${score === value ? 'border-green-deep bg-green-soft' : 'border-line'}`}><input type="radio" name="score" value={value} checked={score === value} onChange={() => { setScore(value); setValidation('') }} />{value}점</label>)}</div></fieldset>
    <div className="grid gap-2"><label className="font-bold" htmlFor="review-comment">리뷰 내용 (선택)</label><textarea id="review-comment" rows={5} maxLength={1000} value={comment} disabled={busy} onChange={event => setComment(limitText(event.target.value, 1000))} aria-describedby="review-length review-policy" className="w-full min-w-0 rounded-md border border-line bg-surface p-3" /><CharCounter id="review-length" value={comment} max={1000} /></div>
    <p id="review-policy" className="text-sm text-ink-secondary">제출한 리뷰는 수정·삭제할 수 없습니다. 연락처 등 개인정보는 적지 마세요.</p>
    {validation && <p id="review-validation" role="alert" className="text-sm text-red-800">{validation}</p>}
    <Button type="submit" busy={busy}>리뷰 등록</Button>
  </form>
}
export default function ReviewWritePage() {
  const { orderId } = useParams()
  const token = useReviewToken()
  const request = useCallback(async () => {
    if (!token) throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.')
    if (!orderId || !/^[1-9]\d*$/.test(orderId) || !Number.isSafeInteger(Number(orderId))) throw new ApiError(404, 'ORDER_NOT_FOUND', '주문을 찾을 수 없습니다.')
    const [me, order] = await Promise.all([reviewWorkspace.me(token), reviewWorkspace.order(token, Number(orderId))])
    if (order.buyerId !== me.id) throw new ApiError(403, 'FORBIDDEN', '주문의 구매자만 리뷰를 작성할 수 있습니다.')
    if (order.status !== 'CONFIRMED') throw new ApiError(409, 'ORDER_NOT_REVIEWABLE', '구매확정 후 리뷰를 작성할 수 있습니다.')
    return order
  }, [orderId, token])
  const { data, loading, error, reload } = useReviewResource(`${token}:${orderId}`, request)
  return <div className="grid w-full gap-4"><h1 className="sr-only">거래 리뷰 작성</h1>{loading && <LoadingState />}{!!error && <ReviewError error={error} retry={() => void reload()} />}{data && token && <ReviewTarget order={data} />}{data && token && <ReviewForm key={`${token}:${data.id}`} order={data} token={token} reload={() => void reload()} />}</div>
}
