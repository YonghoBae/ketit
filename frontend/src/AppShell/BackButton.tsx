import { useLocation, useNavigate } from 'react-router'
import { previousEntry } from './historyTrail'
import { ChevronLeftIcon } from './icons'

/**
 * 뒤로 버튼. `BackBar`와 `AppShell` 밖 화면(`/login` `/signup` `/password-reset`)이
 * 같은 것을 쓴다 — 두 벌로 갈라지면 되돌아가는 자리가 화면마다 달라진다.
 *
 * <p>**`parent`가 있으면 히스토리가 아니라 그 상위 화면으로 간다**(S15P21B105-386). 백바의
 * 뒤로는 "이전 대분류로 돌아가기"다 — 매물 상세에서 `판매 관리`로 들어온 사람이 뒤로를 누르면
 * 매물 상세가 아니라 MY로 간다. 브라우저·시스템 뒤로가기는 그대로 히스토리를 따른다.
 * 바로 앞 항목이 그 상위 화면(경로 일치)이면 `navigate(-1)`로 한 칸 되감는다 — 새로 열면
 * 이동 유형이 REPLACE라 `ScrollRestoration`이 보던 자리를 되살리지 못하고, 히스토리에 같은
 * 화면이 두 칸 남는다. 홈 아래 구획에서 `전체보기`로 들어간 사람이 홈 맨 위에 떨어졌던 것이
 * 이것이다(S15P21B105-331). 앞 항목이 다른 화면이거나 모르면(직접 진입·새로고침 전 기록 밖)
 * 상위 화면을 `replace`로 연다 — push하면 다시 뒤로가기가 이 화면으로 돌아온다. 앞 항목은
 * `historyTrail`이 라우터 이동을 받아 적은 것이다.
 *
 * <p>**`parent`가 없으면 히스토리 뒤로다. 히스토리가 없으면 홈으로 간다.** 로그인·회원가입처럼
 * 어디서든 들어오는 화면이 이 경우다. 주소를 직접 치고 들어오거나 새 탭으로 열면
 * `navigate(-1)`이 이 앱 밖(또는 빈 탭)으로 나가 버린다. 브라우저 라우터의 idx가 0이면
 * 앱 내 이전 항목이 없으므로 홈으로 `replace`한다.
 *
 * <p>로그인 화면에서 뒤로 눌러도 되돌이표가 생기지 않는다. `RequireAuth`가 `replace`로
 * 보내므로 보호된 화면의 히스토리 항목이 `/login`으로 대체돼 있고, 뒤로 가면 그보다 앞
 * 화면으로 나간다.
 */
export default function BackButton({ className = '', parent }: { className?: string; parent?: string }) {
  const navigate = useNavigate()
  const location = useLocation()

  return (
    <button
      type="button"
      aria-label="뒤로"
      className={`grid size-11 place-items-center rounded-full text-ink active:bg-soft ${className}`}
      onClick={() => {
        if (parent !== undefined) {
          const parentPath = new URL(parent, 'http://ketit.local').pathname
          if (previousEntry()?.pathname === parentPath) navigate(-1)
          else navigate(parent, { replace: true })
          return
        }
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
