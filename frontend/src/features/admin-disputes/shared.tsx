import { Link, useLocation } from 'react-router'
import { ApiError } from '../../api'
import Button from '../common/Button'
import { buttonClass } from '../common/buttonStyles'
import { ErrorState } from '../common/AsyncState'

export function AdminError({ error, retry }: { error: unknown; retry?: () => void }) {
  const location = useLocation()
  return <ErrorState error={error} action={error instanceof ApiError && error.status === 401
    ? <Link to="/login" state={{ from: location.pathname + location.search }} className={buttonClass('secondary')}>다시 로그인</Link>
    : retry ? <Button variant="secondary" onClick={retry}>다시 조회</Button> : <Link to="/" className={buttonClass('secondary')}>마켓으로 돌아가기</Link>} />
}
export const panel = 'min-w-0 rounded-lg border border-line bg-surface p-4 sm:p-6'
