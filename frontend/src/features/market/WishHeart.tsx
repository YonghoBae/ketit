import { useNavigate } from 'react-router'
import { HeartButton } from '../my/ui'

/**
 * 공연 카드 위에 겹치는 찜 버튼(`PERF-WISH-001`).
 *
 * **비로그인에도 보인다.** 처음에는 숨겼는데, 그러면 로그인하지 않은 사람에게 찜 기능이
 * 있다는 사실 자체가 보이지 않는다. 누르면 로그인 화면으로 보낸다.
 *
 * `PerformanceCard` 안에 넣지 않는 이유는 그 부품을 마켓·검색·찜 목록이 공유하기 때문이다 —
 * 안에 넣으면 찜과 무관한 화면까지 바뀐다.
 */
export default function WishHeart({
  performanceId,
  title,
  signedIn,
  wished,
  onToggle,
}: {
  performanceId: number
  title: string
  signedIn: boolean
  wished: boolean
  onToggle: (performanceId: number) => void
}) {
  const navigate = useNavigate()

  return (
    /* 모바일 가로 카드에서는 흰 배경 위라 스크림이 필요 없다 — 깔아 두면 회색 동그라미로
       보인다. 데스크톱 세로 카드에서는 하트가 포스터 위에 앉으므로 그때만 깐다. */
    <div className="absolute right-2 top-2 rounded-pill sm:bg-surface/85 sm:shadow-sm sm:backdrop-blur-[2px]">
      <HeartButton
        title={title}
        active={wished}
        onToggle={() => (signedIn ? onToggle(performanceId) : navigate('/login'))}
      />
    </div>
  )
}
