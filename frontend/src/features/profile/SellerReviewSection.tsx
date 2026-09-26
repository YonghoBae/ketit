import SellerReviews from '../reviews/SellerReviews'

/**
 * 판매자가 받은 리뷰 목록. 공개 프로필·공개 리뷰 화면·MY 받은 리뷰가 같이 쓴다.
 * `판매자 리뷰 보기` 링크는 두지 않는다 — 공개 프로필에서는 같은 목록이 바로 위에 있고,
 * 나머지 둘은 그 링크가 가리키는 화면 자신이다.
 */
export default function SellerReviewSection({ sellerId, showSummary }: { sellerId: number; showSummary?: boolean }) {
  return <SellerReviews sellerId={sellerId} showSummary={showSummary} />
}
