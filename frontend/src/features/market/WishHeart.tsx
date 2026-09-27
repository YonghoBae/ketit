import { useLocation, useNavigate } from 'react-router'
import { HeartButton } from '../my/ui'
import { WISH_LOGIN_NOTICE } from './wish'

/**
 * 공연 카드 위에 겹치는 찜 버튼(`PERF-WISH-001`).
 *
 * **비로그인에도 보인다.** 처음에는 숨겼는데, 그러면 로그인하지 않은 사람에게 찜 기능이
 * 있다는 사실 자체가 보이지 않는다. 누르면 로그인 화면으로 보내고, 로그인하면 보던 화면으로
 * 돌아온다(`RequireAuth`와 같은 `state.from` 형식). 안내 문구는 `AuthPage`의 `notice`로 띄운다.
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
  const location = useLocation()

  return (
    /* 하트는 항상 포스터 위에 앉는다. 어두운 포스터와 밝은 포스터 양쪽에서 읽혀야 하는데,
       흰 동그라미를 깔면 포스터 위에 흰 덩어리가 생겨 순위 숫자와 눈을 다툰다. 대신 아이콘
       자체에 흰 테두리와 그림자를 줘서 배경과 무관하게 윤곽이 서게 한다. */
    <div className="absolute right-1 top-1 [&_svg]:drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)] [&_svg]:[paint-order:stroke] [&_svg]:[stroke-linejoin:round] [&_svg]:[stroke-width:3px] [&_svg]:[stroke:white]">
      <HeartButton
        title={title}
        active={wished}
        onToggle={() => (signedIn ? onToggle(performanceId) : navigate('/login', { state: { from: `${location.pathname}${location.search}`, notice: WISH_LOGIN_NOTICE } }))}
      />
    </div>
  )
}
