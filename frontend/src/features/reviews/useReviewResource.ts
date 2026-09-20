import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { USE_MOCK_API } from '../../config/runtime'

export function useReviewToken() { const { token } = useAuth(); return USE_MOCK_API ? 'preview-review' : token }
export function useReviewResource<T>(key: string, request: () => Promise<T>) {
  const generation = useRef(0)
  const [state, setState] = useState<{ key: string; data: T | null; error: unknown; loading: boolean }>({ key, data: null, error: null, loading: true })
  const reload = useCallback(async () => {
    const call = ++generation.current
    setState({ key, data: null, error: null, loading: true })
    try { const data = await request(); if (call === generation.current) setState({ key, data, error: null, loading: false }) }
    catch (error) { if (call === generation.current) setState({ key, data: null, error, loading: false }) }
  }, [key, request])
  const invalidate = useCallback(() => { generation.current++ }, [])
  useEffect(() => { let active = true; queueMicrotask(() => { if (active) void reload() }); return () => { active = false; invalidate() } }, [reload, invalidate])
  return { ...(state.key === key ? state : { data: null, error: null, loading: true }), reload }
}
