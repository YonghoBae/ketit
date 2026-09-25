import SellerReviews from '../reviews/SellerReviews'
import { Link, useLocation } from 'react-router'

export default function SellerReviewSection({ sellerId }: { sellerId: number }) {
  // 리뷰 화면 안에서 같은 목록으로 가는 링크는 제자리 이동일 뿐이라 뺀다(공개 리뷰 화면·MY 받은 리뷰).
  const { pathname } = useLocation()
  const path = pathname.replace(/\/+$/, '')
  const onReviewScreen = path === `/users/${sellerId}/reviews` || path === '/my/reviews'
  return <><SellerReviews sellerId={sellerId} />{!onReviewScreen && <Link className="inline-flex min-h-11 items-center font-bold text-brand-green" to={`/users/${sellerId}/reviews`}>판매자 리뷰 보기</Link>}</>
}
