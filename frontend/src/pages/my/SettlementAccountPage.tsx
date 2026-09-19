import { useAuth } from '../../auth/AuthProvider'
import SettlementAccountPanel from '../../features/account/SettlementAccountPanel'

/**
 * MY → 결제 · 정산 → 정산 계좌. 화면 제목은 백바(`AppShell`)가 그리므로 h1은 `sr-only`다.
 *
 * 계좌 연결·1원 인증·교체는 전부 `SettlementAccountPanel`에 있다. 예전엔 이 경로가
 * "준비 중" 스텁이었고 패널은 `/my/payments` 아래에 얹혀 있었다 — MY 메뉴가 카드와
 * 정산 계좌를 따로 걸어두고 있으니 패널도 자기 경로에 둔다.
 */
export default function SettlementAccountPage() {
  const { token } = useAuth()

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">정산 계좌</h1>
      {token && <SettlementAccountPanel token={token} />}
    </div>
  )
}
