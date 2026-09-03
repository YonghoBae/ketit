import { Link, useLocation } from 'react-router'
import { ApiError } from '../../api/client'
import { USE_MOCK_API } from '../../config/runtime'
import { ErrorState } from '../common/AsyncState'
import Button from '../common/Button'

export function ReviewPreviewNotice() { return USE_MOCK_API ? <p className="rounded-md bg-soft p-3 text-sm">미리보기입니다. 예시 데이터는 서버에 저장되지 않으며 새로고침하면 초기화됩니다.</p> : null }
export function ReviewError({ error, retry }: { error: unknown; retry: () => void }) {
  const location = useLocation()
  const status = error instanceof ApiError ? error.status : 0
  return <ErrorState error={error} action={status === 401 ? <Link className="inline-flex min-h-11 items-center font-bold" to="/login" state={{ from: location.pathname }}>다시 로그인</Link> : status === 403 || status === 404 ? <Link className="inline-flex min-h-11 items-center font-bold" to="/my/purchases">구매 내역으로</Link> : <Button onClick={retry}>다시 조회</Button>} />
}
