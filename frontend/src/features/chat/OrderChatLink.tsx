import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { ApiError } from '../../api/client'
import { findOrderRoom } from './workspace'
import { ChatError } from './ChatFeedback'
import Button from '../common/Button'
export default function OrderChatLink({ orderId }: { orderId: number }) {
  const { token } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  async function open() {
    if (busy) return
    setBusy(true); setError(null)
    try {
      if (!token) throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.')
      const roomId = await findOrderRoom(token, orderId)
      navigate(`/chat/${roomId}`)
    } catch (e) { setError(e) }
    finally { setBusy(false) }
  }
  return <><Button busy={busy} variant="secondary" onClick={() => void open()}>주문 채팅으로</Button>{!!error && <ChatError error={error} retry={() => void open()} />}</>
}
