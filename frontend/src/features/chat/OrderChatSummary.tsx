import { useCallback } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { tradeApi } from '../../api/commerce'
import { ApiError } from '../../api/client'
import { USE_MOCK_API } from '../../config/runtime'
import { reviewWorkspace } from '../reviews/workspace'
import { useProfileResource } from '../profile/useProfileResource'
import { LoadingState } from '../common/AsyncState'
import { ChatError, ChatPreviewNotice } from './ChatFeedback'
import OrderChatLink from './OrderChatLink'

// Existing prototype order ids are not server ids. Numeric orders use the existing REST client.
export default function OrderChatSummary({ orderId }: { orderId: number }) {
  const { token } = useAuth()
  const request = useCallback(async () => {
    if (!token) throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.')
    if (!Number.isSafeInteger(orderId) || orderId <= 0) throw new ApiError(404, 'ORDER_NOT_FOUND', '주문을 찾을 수 없습니다.')
    return USE_MOCK_API ? reviewWorkspace.order(token, orderId) : tradeApi.order(token, orderId)
  }, [token, orderId])
  const { data, loading, error, reload } = useProfileResource(`${token}:${orderId}`, request)
  return <div className="mx-auto grid w-full max-w-2xl gap-4"><h1 className="text-xl font-bold">주문 상세</h1><ChatPreviewNotice />
    {loading && <LoadingState />}{!!error && <ChatError error={error} retry={() => void reload()} />}
    {data && <><p>주문 #{data.id}</p><p>주문 상태: {data.status}</p><OrderChatLink orderId={data.id} /><Link className="inline-flex min-h-11 items-center underline" to="/chat">전체 주문 채팅</Link></>}
  </div>
}
