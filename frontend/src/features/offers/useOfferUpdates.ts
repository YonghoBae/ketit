import { useEffect } from 'react'
import { Client } from '@stomp/stompjs'
import { USE_MOCK_API } from '../../config/runtime'

/** Notifications only invalidate REST data; they never grant payment or mutation rights. */
export function useOfferUpdates(token: string | null, destinations: string, refresh: () => void) {
  useEffect(() => {
    const timer = window.setInterval(refresh, 15000)
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh) }
  }, [refresh])
  useEffect(() => {
    if (USE_MOCK_API || !token || !destinations) return
    const base = new URL(import.meta.env.VITE_API_BASE_URL || window.location.origin, window.location.origin)
    base.pathname = '/ws-chat'; base.search = ''; base.hash = ''
    base.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:'
    const client = new Client({ brokerURL: base.toString(), connectHeaders: { Authorization: `Bearer ${token}` }, reconnectDelay: 5000, connectionTimeout: 10000 })
    client.onConnect = () => {
      for (const destination of destinations.split('|')) client.subscribe(destination, refresh)
      refresh()
    }
    client.onStompError = refresh
    void client.activate()
    return () => { void client.deactivate() }
  }, [token, destinations, refresh])
}
