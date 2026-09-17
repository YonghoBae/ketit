import { Link, useLocation } from 'react-router'
import { ApiError } from '../../api/client'
import { ErrorState } from '../common/AsyncState'
import Button from '../common/Button'
import { buttonClass } from '../common/buttonStyles'

export function ReviewError({ error, retry }: { error: unknown; retry: () => void }) {
  const location = useLocation()
  const status = error instanceof ApiError ? error.status : 0
  return <ErrorState error={error} action={status === 401 ? <Link className={buttonClass('secondary')} to="/login" state={{ from: location.pathname }}>다시 로그인</Link> : status === 403 || status === 404 ? <Link className={buttonClass('secondary')} to="/my/purchases">구매 내역으로</Link> : <Button onClick={retry}>다시 조회</Button>} />
}
