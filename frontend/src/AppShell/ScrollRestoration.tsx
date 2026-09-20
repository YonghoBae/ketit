import { useLayoutEffect, useRef } from 'react'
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
  const previousPathname = useRef(location.pathname)

  useLayoutEffect(() => {
    const saved = positions()
    // 필터·달력 날짜처럼 같은 화면의 쿼리만 바뀌는 경우에는 사용자가 보고 있던
    // 위치를 유지한다. 매 쿼리 변경을 새 페이지로 취급하면 달력 선택 때 화면이 위로 튄다.
    const samePage = previousPathname.current === location.pathname
    const target = navigationType === 'POP'
      ? saved[location.key] ?? 0
      : samePage ? window.scrollY : 0
    previousPathname.current = location.pathname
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
  }, [location.key, location.pathname, navigationType])

  return null
}
