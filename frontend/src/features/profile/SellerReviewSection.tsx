import { Link } from 'react-router'
import { cardClass } from '../my/ui'

/** #76 replaces the destination content with its shared seller review list. */
export default function SellerReviewSection({ sellerId }: { sellerId: number }) {
  return <section className={`${cardClass} grid gap-2`} aria-label="판매자 리뷰"><h2 className="text-base font-extrabold">판매자 리뷰</h2><Link className="inline-flex min-h-11 items-center font-bold text-green-deep" to={`/users/${sellerId}/reviews`}>판매자 리뷰 보기</Link></section>
}
