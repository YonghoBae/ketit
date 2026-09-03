import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import type { ChatMessage, ChatRoom } from '../../api/chat'
import { chatTransport, chatWorkspace } from './workspace'
import { mergeMessages } from './messages'
import type { ConnectionState } from './transport'

const isPageVisible = () => document.visibilityState !== 'hidden'

export function useOrderChat(token: string | null, roomId: number) {
  const [room, setRoom] = useState<ChatRoom | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [pageError, setPageError] = useState<unknown>(null)
  const [recoveryError, setRecoveryError] = useState<unknown>(null)
  const [readError, setReadError] = useState<unknown>(null)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [olderBusy, setOlderBusy] = useState(false)
  const [recovering, setRecovering] = useState(false)
  const [connection, setConnection] = useState<ConnectionState>('connecting')
  const [revision, setRevision] = useState(0)
  const [connectionRevision, setConnectionRevision] = useState(0)
  const active = useRef(false)
  const generation = useRef(0)
  const readPosition = useRef(0)
  const readPending = useRef(false)
  const readAttempt = useRef(0)
  const readTarget = useRef(0)
  const recoveryFloor = useRef(0)
  const recoveryPending = useRef(false)
  const olderPending = useRef(false)
  const seenCursors = useRef(new Set<string>())
  const failAccess = useCallback((e: unknown) => { if (active.current && e instanceof ApiError && [401, 403, 404].includes(e.status)) { setError(e); setMessages([]) } }, [])
  const merge = useCallback((batch: ChatMessage[]) => { if (active.current) setMessages(old => mergeMessages(roomId, old, batch)) }, [roomId])
  useEffect(() => {
    active.current = true
    const effectGeneration = ++generation.current
    let cancelled = false
    seenCursors.current.clear()
    const load = async () => {
      try {
        if (!token) throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.')
        if (!Number.isSafeInteger(roomId) || roomId <= 0) throw new ApiError(404, 'CHAT_ROOM_NOT_FOUND', '채팅방을 찾을 수 없습니다.')
        const detail = await chatWorkspace.room(token, roomId)
        if (detail.roomId !== roomId) throw new Error('채팅방 식별자를 확인할 수 없습니다.')
        const page = await chatWorkspace.messages(token, roomId)
        if (page.hasNext && !page.nextCursor) throw new Error('이전 메시지 페이지 정보를 확인할 수 없습니다.')
        if (cancelled) return
        setRoom(detail); setMessages(mergeMessages(roomId, page.items)); setNextCursor(page.hasNext ? page.nextCursor : null)
        readPosition.current = detail.myLastReadMessageId ?? 0
        readAttempt.current = 0
        readTarget.current = 0
        recoveryFloor.current = page.items.length ? Math.max(...page.items.map(m => m.messageId)) : detail.myLastReadMessageId ?? 0
      } catch (e) { if (!cancelled) setError(e) }
      finally { if (!cancelled) setLoading(false) }
    }
    void load()
    return () => { cancelled = true; active.current = false; generation.current = effectGeneration + 1 }
  }, [token, roomId, revision])
  const recover = useCallback(async () => {
    if (!token || recoveryPending.current || !active.current) return
    recoveryPending.current = true; setRecovering(true); setRecoveryError(null)
    const call = generation.current
    const afterMessageId = recoveryFloor.current
    let cursor: string | undefined
    const cursors = new Set<string>()
    const recovered: ChatMessage[] = []
    try {
      do {
        const page = await chatWorkspace.messages(token, roomId, { ...(afterMessageId > 0 ? { afterMessageId } : {}), cursor })
        if (!active.current || call !== generation.current) return
        recovered.push(...page.items)
        merge(page.items)
        if (!page.hasNext) break
        if (!page.nextCursor || cursors.has(page.nextCursor)) throw new Error('복구 페이지 정보를 확인할 수 없습니다.')
        cursor = page.nextCursor; cursors.add(cursor)
      } while (cursor)
      recoveryFloor.current = Math.max(afterMessageId, ...recovered.map(m => m.messageId))
    } catch (e) { if (active.current && call === generation.current) { setRecoveryError(e); failAccess(e) } }
    finally { recoveryPending.current = false; if (active.current) setRecovering(false) }
  }, [token, roomId, merge, failAccess])
  useEffect(() => {
    if (!token || !room || error) return
    let subscribed = true
    const disconnect = chatTransport(token, roomId, { message: message => { if (subscribed) merge([message]) }, connected: () => { if (subscribed) void recover() }, state: state => { if (subscribed) setConnection(state) } })
    return () => { subscribed = false; disconnect() }
  }, [token, roomId, room, error, merge, recover, connectionRevision])
  const older = async () => {
    if (!token || !nextCursor || olderPending.current) return
    olderPending.current = true; setOlderBusy(true); setPageError(null)
    const call = generation.current
    try {
      const page = await chatWorkspace.messages(token, roomId, { cursor: nextCursor })
      if (!active.current || call !== generation.current) return
      if (page.hasNext && (!page.nextCursor || page.nextCursor === nextCursor || seenCursors.current.has(page.nextCursor))) throw new Error('이전 메시지 페이지 정보를 확인할 수 없습니다.')
      seenCursors.current.add(nextCursor); merge(page.items); setNextCursor(page.hasNext ? page.nextCursor : null)
    } catch (e) { if (active.current && call === generation.current) { setPageError(e); failAccess(e) } }
    finally { olderPending.current = false; if (active.current) setOlderBusy(false) }
  }
  const read = useCallback(async (messageId: number, retry = false) => {
    if (!token || !messageId || !isPageVisible()) return
    readTarget.current = Math.max(readTarget.current, messageId)
    if (readPending.current || messageId <= readPosition.current || (!retry && messageId <= readAttempt.current)) return
    readPending.current = true
    const call = generation.current
    try {
      while (active.current && call === generation.current && isPageVisible()) {
        const target = readTarget.current
        if (target <= readPosition.current || (!retry && target <= readAttempt.current)) break
        readAttempt.current = target
        const response = await chatWorkspace.markRead(token, roomId, target)
        if (!active.current || call !== generation.current) break
        readPosition.current = response.lastReadMessageId; setReadError(null)
        if (readTarget.current <= target) break
      }
    } catch (e) { if (active.current && call === generation.current) { setReadError(e); failAccess(e) } }
    finally { readPending.current = false }
  }, [token, roomId, failAccess])
  return { room, messages, loading, error, pageError, readError, recoveryError, nextCursor, olderBusy, recovering, connection, older, recover, read, failAccess, sent: (message: ChatMessage) => merge([message]), reload: () => { setLoading(true); setError(null); setRoom(null); setMessages([]); setPageError(null); setReadError(null); setRecoveryError(null); setRevision(v => v + 1) }, reconnect: () => setConnectionRevision(v => v + 1) }
}
