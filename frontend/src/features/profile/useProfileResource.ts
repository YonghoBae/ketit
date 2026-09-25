import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { USE_MOCK_API } from '../../config/runtime'
import { ApiError } from '../../api/client'
import { profileWorkspace } from './workspace'

/**
 * keepData: 같은 key를 다시 부를 때 이전 응답을 그린 채로 둔다(stale-while-revalidate).
 * 재조회마다 data가 null이 되면 그 아래 폼·알림이 통째로 다시 마운트돼 입력과 안내가 사라진다.
 * 오류가 나면 이전 응답도 숨긴다 — 401/403 뒤에 남은 개인 정보를 보여 주지 않는다.
 */
export function useProfileResource<T>(key: string, request: () => Promise<T>, { keepData = false }: { keepData?: boolean } = {}) {
  const generation = useRef(0)
  const [state, setState] = useState<{ key: string; data: T | null; error: unknown; loading: boolean }>({ key, data: null, error: null, loading: true })
  const reload = useCallback(async () => {
    const call = ++generation.current
    setState(current => ({ key, data: keepData && current.key === key ? current.data : null, error: null, loading: true }))
    try {
      const data = await request()
      if (call === generation.current) setState({ key, data, error: null, loading: false })
    } catch (error) { if (call === generation.current) setState({ key, data: null, error, loading: false }) }
  }, [key, request, keepData])
  useEffect(() => {
    let active = true
    queueMicrotask(() => { if (active) void reload() })
    const cleanup = () => { active = false; generation.current++ }
    return cleanup
  }, [reload])
  return { ...(state.key === key ? state : { data: null, error: null, loading: true }), reload }
}
export function useMyProfile(options?: { keepData?: boolean }) {
  const { token: authToken } = useAuth()
  const token = USE_MOCK_API ? 'preview-profile' : authToken
  const request = useCallback(async () => {
    if (!token) throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.')
    return profileWorkspace.me(token)
  }, [token])
  return { ...useProfileResource(token ?? 'anonymous', request, options), token }
}
