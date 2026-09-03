import { Link, useLocation } from 'react-router'
import { ApiError } from '../../api/client'
import Button from '../common/Button'
import { ErrorState } from '../common/AsyncState'
import { USE_MOCK_API } from '../../config/runtime'

export function ProfilePreviewNotice() {
  return USE_MOCK_API ? <p className="rounded-md bg-soft p-3 text-sm">미리보기 모드입니다. 예시 프로필로 동작하며 서버에 저장되지 않습니다. 새로고침하면 초기화됩니다.</p> : null
}
export function ProfileError({ error, retry }: { error: unknown; retry: () => void }) {
  const location = useLocation()
  const status = error instanceof ApiError ? error.status : undefined
  return <ErrorState error={error} title={status === 403 ? '조회 권한이 없습니다.' : status === 404 ? '프로필을 찾을 수 없습니다.' : undefined} action={status === 401
    ? <Link className="inline-flex min-h-11 items-center font-bold text-green-deep" to="/login" state={{ from: `${location.pathname}${location.search}` }}>다시 로그인</Link>
    : status === 403 || status === 404 ? <Link className="inline-flex min-h-11 items-center font-bold" to="/">마켓으로 돌아가기</Link> : <Button onClick={retry}>다시 불러오기</Button>} />
}
