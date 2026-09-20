import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { USE_MOCK_API } from '../../config/runtime'
import { ApiError } from '../../api/client'
import { profileWorkspace } from './workspace'

export function useProfileResource<T>(key: string, request: () => Promise<T>) {
  const generation = useRef(0)
  const [state, setState] = useState<{ key: string; data: T | null; error: unknown; loading: boolean }>({ key, data: null, error: null, loading: true })
  const reload = useCallback(async () => {
    const call = ++generation.current
    setState({ key, data: null, error: null, loading: true })
    try {
      const data = await request()
      if (call === generation.current) setState({ key, data, error: null, loading: false })
    } catch (error) { if (call === generation.current) setState({ key, data: null, error, loading: false }) }
  }, [key, request])
  useEffect(() => {
    let active = true
    queueMicrotask(() => { if (active) void reload() })
    const cleanup = () => { active = false; generation.current++ }
    return cleanup
  }, [reload])
  return { ...(state.key === key ? state : { data: null, error: null, loading: true }), reload }
}
export function useMyProfile() {
  const { token: authToken } = useAuth()
  const token = USE_MOCK_API ? 'preview-profile' : authToken
  const request = useCallback(async () => {
    if (!token) throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.')
    return profileWorkspace.me(token)
  }, [token])
  return { ...useProfileResource(token ?? 'anonymous', request), token }
}
