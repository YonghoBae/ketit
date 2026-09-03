import { Link, useLocation } from 'react-router'
import { ApiError } from '../../api/client'
import { USE_MOCK_API } from '../../config/runtime'
import { ErrorState } from '../common/AsyncState'
import Button from '../common/Button'
export function ChatPreviewNotice() {
  return USE_MOCK_API ? <p className="rounded-md bg-soft p-3 text-sm">미리보기입니다. 예시 대화이며 서버에 저장되지 않습니다. 실제 상대방과 실시간으로 연결되지 않습니다.</p> : null
}
export function ChatError({ error, retry }: { error: unknown; retry?: () => void }) {
  const location = useLocation()
  const status = error instanceof ApiError ? error.status : 0
  return <ErrorState error={error} title={status === 403 ? '채팅방 접근 권한이 없습니다.' : status === 404 ? '주문 또는 채팅방을 찾을 수 없습니다.' : '채팅 요청을 처리하지 못했어요.'} action={status === 401 ? <Link className="inline-flex min-h-11 items-center font-bold" to="/login" state={{ from: location.pathname }}>다시 로그인</Link> : status === 403 || status === 404 ? <Link className="inline-flex min-h-11 items-center font-bold" to="/chat">채팅 목록으로</Link> : retry ? <Button onClick={retry}>다시 불러오기</Button> : undefined} />
}
