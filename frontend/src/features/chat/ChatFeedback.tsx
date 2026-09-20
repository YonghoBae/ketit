import { Link, useLocation } from 'react-router'
import { ApiError } from '../../api/client'
import { ErrorState } from '../common/AsyncState'
import Button from '../common/Button'
import { buttonClass } from '../common/buttonStyles'
export function ChatError({ error, retry }: { error: unknown; retry?: () => void }) {
  const location = useLocation()
  const status = error instanceof ApiError ? error.status : 0
  return <ErrorState error={error} title={status === 403 ? '채팅방 접근 권한이 없습니다.' : status === 404 ? '주문 또는 채팅방을 찾을 수 없습니다.' : '채팅 요청을 처리하지 못했어요.'} action={status === 401 ? <Link className={buttonClass('secondary')} to="/login" state={{ from: location.pathname }}>다시 로그인</Link> : status === 403 || status === 404 ? <Link className={buttonClass('secondary')} to="/chat">채팅 목록으로</Link> : retry ? <Button onClick={retry}>다시 불러오기</Button> : undefined} />
}
