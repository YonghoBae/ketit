import { useLocation, useNavigate } from 'react-router'
import { ChevronLeftIcon } from './icons'

/**
 * 뒤로 버튼. `BackBar`와 `AppShell` 밖 화면(`/login` `/signup` `/password-reset`)이
 * 같은 것을 쓴다 — 두 벌로 갈라지면 되돌아가는 자리가 화면마다 달라진다.
 *
 * <p>**히스토리가 없으면 홈으로 간다.** 주소를 직접 치고 들어오거나 새 탭으로 열면
 * `navigate(-1)`이 이 앱 밖(또는 빈 탭)으로 나가 버린다. `location.key`가 `'default'`인
 * 것이 그 경우이며, 그때는 홈으로 `replace`한다 — push하면 다시 뒤로가기가 이 화면으로
 * 돌아온다.
 *
 * <p>로그인 화면에서 뒤로 눌러도 되돌이표가 생기지 않는다. `RequireAuth`가 `replace`로
 * 보내므로 보호된 화면의 히스토리 항목이 `/login`으로 대체돼 있고, 뒤로 가면 그보다 앞
 * 화면으로 나간다.
 */
export default function BackButton({ className = '' }: { className?: string }) {
  const navigate = useNavigate()
  const location = useLocation()

  return (
    <button
      type="button"
      aria-label="뒤로"
      className={`grid size-11 place-items-center rounded-full text-ink active:bg-soft ${className}`}
      onClick={() => (location.key === 'default' ? navigate('/', { replace: true }) : navigate(-1))}
    >
      <ChevronLeftIcon />
    </button>
  )
}
