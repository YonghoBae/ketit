import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'
import { restoreScroll } from './restoreScroll'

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
    // 뒤로 온 목록은 재조회 동안 문서가 짧다. 한 번만 옮기면 목표가 그 높이에 잘리므로
    // 문서가 자랄 때까지 몇 프레임 기다린다(`restoreScroll`).
    const stop = restoreScroll(target)

    return () => {
      stop()
      try {
        sessionStorage.setItem(storageKey, JSON.stringify({ ...positions(), [location.key]: window.scrollY }))
      } catch {
        // 저장 공간을 쓸 수 없어도 화면 이동은 막지 않는다.
      }
    }
  }, [location.key, location.pathname, navigationType])

  return null
}
