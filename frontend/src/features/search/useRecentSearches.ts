import { useCallback, useState } from 'react'

const STORAGE_KEY = 'ketit.recent-searches'

function readRecent() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string').slice(0, 6) : []
  } catch {
    return []
  }
}

export function useRecentSearches() {
  const [recent, setRecent] = useState<string[]>(readRecent)
  const persist = useCallback((next: string[]) => {
    setRecent(next)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  }, [])
  const remember = useCallback((query: string) => {
    const normalized = query.trim()
    if (!normalized) return
    setRecent((current) => {
      const next = [normalized, ...current.filter((item) => item !== normalized)].slice(0, 6)
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      return next
    })
  }, [])
  return {
    recent,
    remember,
    remove: (query: string) => persist(recent.filter((item) => item !== query)),
    clear: () => persist([]),
  }
}
