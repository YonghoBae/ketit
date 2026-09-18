import { useLayoutEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router'

const storageKey = 'ketit:scroll-positions'

function positions(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey) ?? '{}') as Record<string, number>
  } catch {
    return {}
  }
}

/** 브라우저 뒤로/앞으로 이동에서 목록의 기존 스크롤 위치를 복원한다. */
export default function ScrollRestoration() {
  const location = useLocation()
  const navigationType = useNavigationType()

  useLayoutEffect(() => {
    const saved = positions()
    const target = navigationType === 'POP' ? saved[location.key] ?? 0 : 0
    const frame = requestAnimationFrame(() => {
      // jsdom은 메서드만 노출하고 구현하지 않는다. 브라우저에서만 복원한다.
      if (!navigator.userAgent.includes('jsdom')) window.scrollTo({ top: target, behavior: 'auto' })
    })

    return () => {
      cancelAnimationFrame(frame)
      try {
        sessionStorage.setItem(storageKey, JSON.stringify({ ...positions(), [location.key]: window.scrollY }))
      } catch {
        // 저장 공간을 쓸 수 없어도 화면 이동은 막지 않는다.
      }
    }
  }, [location.key, navigationType])

  return null
}
