import type { ChatMessage } from '../../api/chat'
export function mergeMessages(roomId: number, ...batches: ChatMessage[][]): ChatMessage[] {
  const messages = new Map<number, ChatMessage>()
  for (const message of batches.flat()) if (message.roomId === roomId) messages.set(message.messageId, message)
  return [...messages.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.messageId - b.messageId)
}
export function parseMessageEvent(body: string, roomId: number): ChatMessage | null {
  try {
    const event = JSON.parse(body)
    const m = event.message
    if (event.eventType !== 'MESSAGE_CREATED' || event.roomId !== roomId || !m || !Number.isSafeInteger(m.messageId) || m.messageId <= 0 || !Number.isSafeInteger(m.senderId) || !['TEXT', 'IMAGE'].includes(m.type) || !Array.isArray(m.images) || !Number.isFinite(Date.parse(m.createdAt))) return null
    if (m.type === 'TEXT' && typeof m.text !== 'string') return null
    return { ...m, roomId }
  } catch { return null }
}
