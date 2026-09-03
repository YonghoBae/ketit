import { describe, expect, it } from 'vitest'
import { mergeMessages, parseMessageEvent } from './messages'
import type { ChatMessage } from '../../api/chat'
const message: ChatMessage = { messageId: 2, roomId: 7781, senderId: 733, type: 'TEXT', text: '안내', images: [], createdAt: '2026-09-01T01:00:00Z' }
describe('chat message normalization', () => {
  it('merges duplicate pages and REST/socket responses and sorts by server time/id', () => {
    expect(mergeMessages(7781, [message, { ...message, messageId: 3 }], [message, { ...message, messageId: 1 }]).map(m => m.messageId)).toEqual([1, 2, 3])
  })
  it('never mixes messages from another room', () => { expect(mergeMessages(7782, [message])).toEqual([]) })
  it('uses the outer event roomId, not an invented nested field', () => {
    const { roomId, ...payload } = message
    expect(parseMessageEvent(JSON.stringify({ eventType: 'MESSAGE_CREATED', roomId, message: payload }), roomId)).toEqual(message)
  })
  it('rejects malformed and foreign events', () => {
    for (const body of ['{', '{}', JSON.stringify({ eventType: 'MESSAGE_CREATED', roomId: 2, message })]) expect(parseMessageEvent(body, 7781)).toBeNull()
  })
})
