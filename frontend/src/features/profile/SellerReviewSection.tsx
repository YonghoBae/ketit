import SellerReviews from '../reviews/SellerReviews'
import { Link } from 'react-router'

export default function SellerReviewSection({ sellerId }: { sellerId: number }) {
  return <><SellerReviews sellerId={sellerId} /><Link className="inline-flex min-h-11 items-center font-bold text-brand-green" to={`/users/${sellerId}/reviews`}>판매자 리뷰 보기</Link></>
}
