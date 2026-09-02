import { HonestyNote, cardClass } from '../../features/my/ui'
import { reviewCount, reviews, userProfile } from '../../data/mockData'

/**
 * 원본 `reviews-list` 5421. MY 홈은 후기를 14개라고 썼지만 이 화면이 12건이라
 * 하고 실제 목록도 여기 있다 — 두 화면 모두 `reviewCount`(12)를 쓴다.
 */
export default function ReviewsPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only">신뢰 등급 & 거래 후기</h1>

      <section className={`${cardClass} text-center`}>
        <p className="text-xs font-bold text-ink-secondary">나의 GETIT 신뢰 등급</p>
        <strong className="mt-1.5 block text-2xl font-extrabold text-green-deep">
          {userProfile.level}
        </strong>
        <p className="mt-0.5 text-sm font-bold text-ink">{userProfile.levelTitle}</p>
        <p className="mt-2 text-xs text-ink-secondary">{userProfile.levelStats}</p>
      </section>

      <section>
        <h2 className="mb-2 px-1 text-sm font-bold text-ink">받은 거래 후기 ({reviewCount}건)</h2>
        {/* 원본은 후기 사이를 여백으로만 나눈다 — 구분선을 넣지 않는다. */}
        <ul className={`${cardClass} flex flex-col gap-4`}>
          {reviews.map((review) => (
            <li key={review.id}>
              <div className="flex items-center justify-between gap-2">
                <strong className="text-sm font-bold text-ink">{review.author}</strong>
                <span className="text-xs text-ink-secondary">{review.timeLabel}</span>
              </div>
              <p className="mt-1 text-sm leading-relaxed text-ink">{review.body}</p>
              <p className="mt-1 text-xs text-ink-secondary">관람 공연: {review.performance}</p>
            </li>
          ))}
        </ul>
        <div className="mt-2">
          <HonestyNote>
            최근 {reviews.length}건만 보여줘요. 전체 {reviewCount}건은 정산 이후 순서대로
            쌓입니다.
          </HonestyNote>
        </div>
      </section>
    </div>
  )
}
