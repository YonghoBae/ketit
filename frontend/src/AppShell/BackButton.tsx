import { useLocation, useNavigate } from 'react-router'
import { ChevronLeftIcon } from './icons'

/**
 * 뒤로 버튼. `BackBar`와 `AppShell` 밖 화면(`/login` `/signup` `/password-reset`)이
 * 같은 것을 쓴다 — 두 벌로 갈라지면 되돌아가는 자리가 화면마다 달라진다.
 *
 * <p>**히스토리가 없으면 홈으로 간다.** 주소를 직접 치고 들어오거나 새 탭으로 열면
 * `navigate(-1)`이 이 앱 밖(또는 빈 탭)으로 나가 버린다. 브라우저 라우터의 idx가 0이면
 * 앱 내 이전 항목이 없으므로 홈으로 `replace`한다 — push하면 다시 뒤로가기가 이 화면으로
 * 돌아온다.
 *
 * <p>로그인 화면에서 뒤로 눌러도 되돌이표가 생기지 않는다. `RequireAuth`가 `replace`로
 * 보내므로 보호된 화면의 히스토리 항목이 `/login`으로 대체돼 있고, 뒤로 가면 그보다 앞
 * 화면으로 나간다.
 *
 * <p>`to`를 주면 히스토리를 거치지 않고 **언제나 그 자리로** 간다. 화면 안에서 주소가
 * 여러 번 바뀌는 곳(임박 공연의 날짜·보기 전환)은 히스토리 뒤로가 그 단계를 하나씩
 * 되짚어서, 백바를 눌러도 화면을 벗어나지 못한다. `replace`로 가야 그 화면이 히스토리에
 * 남지 않는다 — push하면 뒤로가기가 도로 여기로 돌아온다.
 */
export default function BackButton({ className = '', to }: { className?: string; to?: string }) {
  const navigate = useNavigate()
  const location = useLocation()

  return (
    <button
      type="button"
      aria-label="뒤로"
      className={`grid size-11 place-items-center rounded-full text-ink active:bg-soft ${className}`}
      onClick={() => {
        if (to !== undefined) { navigate(to, { replace: true }); return }
        const index: unknown = window.history.state?.idx
        const hasPrevious = typeof index === 'number' ? index > 0 : location.key !== 'default'
        if (hasPrevious) navigate(-1)
        else navigate('/', { replace: true })
      }}
    >
      <ChevronLeftIcon />
    </button>
  )
}
