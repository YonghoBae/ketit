import { Client, type StompSubscription } from '@stomp/stompjs'
import type { ChatMessage } from '../../api/chat'
import { parseMessageEvent } from './messages'
export type ConnectionState = 'connecting' | 'connected' | 'disconnected' | 'failed' | 'preview'
export type ChatTransport = (token: string, roomId: number, callbacks: { message: (message: ChatMessage) => void; connected: () => void; state: (state: ConnectionState) => void }) => () => void
// Notifications only. Three unsuccessful connection attempts, then explicit retry.
export const connectChat: ChatTransport = (token, roomId, callbacks) => {
  const url = new URL(import.meta.env.VITE_API_BASE_URL || window.location.origin, window.location.origin)
  url.pathname = '/ws-chat'; url.search = ''; url.hash = ''; url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  let disposed = false
  let failures = 0
  let subscription: StompSubscription | undefined
  const client = new Client({ brokerURL: url.toString(), connectHeaders: { Authorization: `Bearer ${token}` }, reconnectDelay: 3000, connectionTimeout: 10000 })
  const fail = () => { if (disposed) return; callbacks.state('failed'); client.reconnectDelay = 0; void client.deactivate() }
  client.onConnect = () => {
    if (disposed) return
    failures = 0
    subscription?.unsubscribe()
    subscription = client.subscribe(`/sub/chat-rooms/${roomId}`, frame => { const message = parseMessageEvent(frame.body, roomId); if (!disposed && message) callbacks.message(message) })
    callbacks.state('connected'); callbacks.connected()
  }
  client.onWebSocketClose = () => { subscription = undefined; if (disposed || client.reconnectDelay === 0) return; if (++failures >= 3) fail(); else callbacks.state('disconnected') }
  client.onStompError = fail
  callbacks.state('connecting')
  client.activate()
  return () => { disposed = true; if (client.connected) subscription?.unsubscribe(); void client.deactivate() }
}
export const previewTransport: ChatTransport = (_token, _room, callbacks) => {
  callbacks.state('preview')
  return () => undefined
}
