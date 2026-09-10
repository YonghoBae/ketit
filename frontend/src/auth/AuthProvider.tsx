import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiError, accountApi, configureAuthRefresh, refreshAuthSession, type LoginResponse, type UserProfile } from '../api'
import { USE_MOCK_API } from '../config/runtime'

const STORAGE_KEY = 'ketit.auth'
const terminalRefreshCodes = new Set([
  'REFRESH_TOKEN_NOT_FOUND',
  'REFRESH_TOKEN_EXPIRED',
  'REFRESH_TOKEN_REVOKED',
])

type StoredAuth = LoginResponse
type AuthState = {
  role?: 'USER' | 'ADMIN' | null
  token: string | null
  user: UserProfile | null
  loading: boolean
  login(email: string, password: string): Promise<void>
  signup(email: string, password: string, nickname: string, phoneVerificationId: number, code: string): Promise<void>
  logout(): Promise<void>
  refreshUser(): Promise<void>
}

const missingProvider = async () => { throw new Error('AuthProvider is required') }
const AuthContext = createContext<AuthState>({
  token: USE_MOCK_API ? 'mock-token' : null,
  user: null,
  loading: false,
  login: missingProvider,
  signup: missingProvider,
  logout: async () => undefined,
  refreshUser: missingProvider,
})

function readStoredAuth(): StoredAuth | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    if (!value) return null
    const parsed = JSON.parse(value) as StoredAuth
    const accessExpiry = new Date(parsed.expiresAt).getTime()
    const refreshExpiry = new Date(parsed.refreshTokenExpiresAt).getTime()
    if (
      !parsed.accessToken ||
      !parsed.refreshToken ||
      parsed.tokenType !== 'Bearer' ||
      !Number.isFinite(accessExpiry) ||
      !Number.isFinite(refreshExpiry) ||
      refreshExpiry <= Date.now()
    ) {
      localStorage.removeItem(STORAGE_KEY)
      return null
    }
    return parsed
  } catch {
    localStorage.removeItem(STORAGE_KEY)
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  if (USE_MOCK_API) return <AuthContext.Provider value={previewAuth}>{children}</AuthContext.Provider>
  return <SessionAuthProvider>{children}</SessionAuthProvider>
}

// Preview does not read persisted real credentials or start refresh/API effects.
const previewAuth: AuthState = {
  token: 'mock-token', user: null, loading: false,
  login: async () => undefined,
  signup: async () => undefined,
  logout: async () => undefined,
  refreshUser: async () => undefined,
}

function SessionAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StoredAuth | null>(() => readStoredAuth())
  const [user, setUser] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(Boolean(session))
  const sessionRef = useRef(session)

  useEffect(() => {
    sessionRef.current = session
  }, [session])

  const clearSession = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY)
    setSession(null)
    setUser(null)
    setLoading(false)
  }, [])

  const logout = useCallback(async () => {
    const refreshToken = session?.refreshToken
    clearSession()
    if (refreshToken) await accountApi.logout(refreshToken).catch(() => undefined)
  }, [clearSession, session?.refreshToken])

  const saveSession = useCallback((next: StoredAuth) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    sessionRef.current = next
    setSession(next)
    setLoading(true)
  }, [])

  useEffect(() => {
    configureAuthRefresh(async () => {
      const current = sessionRef.current
      if (!current) return null
      try {
        const next = await accountApi.refresh(current.refreshToken)
        sessionRef.current = next
        saveSession(next)
        return next.accessToken
      } catch (error) {
        if (error instanceof ApiError && terminalRefreshCodes.has(error.code)) {
          sessionRef.current = null
          clearSession()
          return null
        }
        throw error
      }
    })
    return () => configureAuthRefresh(null)
  }, [clearSession, saveSession])

  const refreshUser = useCallback(async () => {
    if (!session) return
    try {
      setUser(await accountApi.me(session.accessToken))
    } catch (error) {
      if (error instanceof Error && 'status' in error && error.status === 401) await logout()
      throw error
    }
  }, [logout, session])

  useEffect(() => {
    if (!session) return
    let active = true
    accountApi.me(session.accessToken)
      .then((profile) => { if (active) setUser(profile) })
      .catch((error: unknown) => {
        if (active && error instanceof Error && 'status' in error && error.status === 401) void logout()
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [logout, session])

  useEffect(() => {
    if (!session) return
    const expiresAt = new Date(session.expiresAt).getTime()
    const refreshIn = Math.max(0, expiresAt - Date.now() - 60_000)
    const timer = window.setTimeout(() => {
      void refreshAuthSession().catch(() => undefined)
    }, refreshIn)
    return () => window.clearTimeout(timer)
  }, [session])

  const value = useMemo<AuthState>(() => ({
    role: session?.role ?? null,
    token: session?.accessToken ?? null,
    user,
    loading,
    async login(email, password) { saveSession(await accountApi.login({ email, password })) },
    async signup(email, password, nickname, phoneVerificationId, code) {
      await accountApi.signup({ email, password, nickname, phoneVerificationId, code })
      saveSession(await accountApi.login({ email, password }))
    },
    logout,
    refreshUser,
  }), [loading, logout, refreshUser, saveSession, session?.accessToken, session?.role, user])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  return useContext(AuthContext)
}
