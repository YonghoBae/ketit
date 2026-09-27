import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { notifyPerformanceViewed } from '../api/viewedEvents'
import { StoreProvider } from '../data/store'
import useLatestViewed from './useLatestViewed'

// 실제 API 경로를 본다. 테스트는 기본이 목업이라 스위치와 인증을 바꿔 둔다.
vi.mock('../config/runtime', () => ({ USE_MOCK_API: false, USE_REAL_API: true }))
const auth = vi.hoisted(() => ({ token: null as string | null }))
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ token: auth.token }) }))

const wrapper = ({ children }: { children: ReactNode }) => <StoreProvider>{children}</StoreProvider>

let calls: string[]
beforeEach(() => {
  calls = []
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    calls.push(String(input))
    return new Response(JSON.stringify({
      items: [{ id: 7, title: '아이유 콘서트', posterUrl: 'https://example.com/iu.jpg', viewedAt: '2026-09-17T00:00:00Z' }],
    }), { status: 200 })
  }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  auth.token = null
})

it('비로그인이면 부르지 않고 null이다', () => {
  const { result } = renderHook(() => useLatestViewed(), { wrapper })
  expect(result.current).toBeNull()
  expect(calls).toHaveLength(0)
})

it('로그인하면 최근 본 첫 항목만 한 번 받고, 조회 기록이 새로 남을 때만 다시 받는다', async () => {
  auth.token = 'token-1'
  const { result, rerender } = renderHook(() => useLatestViewed(), { wrapper })

  await waitFor(() => expect(result.current).toEqual({ title: '아이유 콘서트', posterUrl: 'https://example.com/iu.jpg' }))
  expect(calls).toHaveLength(1)
  expect(calls[0]).toContain('/api/performances/viewed?limit=1')

  // 다시 그려도(화면 이동) 새로 받지 않는다.
  rerender()
  expect(calls).toHaveLength(1)

  act(() => notifyPerformanceViewed())
  await waitFor(() => expect(calls).toHaveLength(2))
})

// PERF-VIEW-008: 목록에서 지운 뒤에도 같은 신호로 다시 받는다. 다 지웠으면 썸네일을 내린다.
it('최근 본 목록을 비운 뒤 신호가 오면 썸네일이 사라진다', async () => {
  auth.token = 'token-1'
  const { result } = renderHook(() => useLatestViewed(), { wrapper })
  await waitFor(() => expect(result.current?.title).toBe('아이유 콘서트'))

  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ items: [] }), { status: 200 })))
  act(() => notifyPerformanceViewed())

  await waitFor(() => expect(result.current).toBeNull())
})
