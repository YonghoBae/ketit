import { useLayoutEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router'
import type { NavigationType } from 'react-router'

/**
 * 이 탭에서 라우터가 지나온 히스토리 항목. 백바의 뒤로(`BackButton`)가 "바로 앞 항목이 상위
 * 화면인가"를 알아야 하는데 브라우저는 앞 항목의 주소를 알려 주지 않는다 — 그래서 라우터의
 * 이동을 직접 받아 적는다.
 *
 * - PUSH는 지금 자리 뒤를 잘라 내고 새 항목을 붙인다(브라우저와 같다).
 * - REPLACE는 지금 자리만 바꾼다. 앞 항목은 그대로다.
 * - POP은 항목을 `key`로 찾아 자리만 옮긴다. 모르는 항목이면(첫 진입, 기록 밖으로 되감기)
 *   그 항목 하나에서 다시 시작한다 — 앞을 모르면 백바는 상위 화면을 새로 연다.
 *
 * 모달 표식(`modalHistory`)은 라우터 이동이 아니라 여기 적히지 않는다. 표식은 밑 항목과
 * 주소·`key`가 같아서, 모달 안 링크로 떠난 뒤 한 칸 되감으면 표식에 서지만 라우터에는 밑
 * 항목으로 보인다 — 기록과 어긋나지 않는다.
 *
 * 새로고침해도 이어지도록 탭 저장소에 둔다. 브라우저 라우터의 `key`는 `history.state`에 남아
 * 새로고침 뒤에도 같다.
 */
type Entry = { key: string; pathname: string }

const storageKey = 'ketit:history-trail'
const maxEntries = 100

let trail: Entry[] = []
let position = -1
let restored = false

function restore() {
  if (restored) return
  restored = true
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') as { trail: Entry[]; position: number } | null
    if (saved && Array.isArray(saved.trail) && typeof saved.position === 'number') {
      trail = saved.trail
      position = saved.position
    }
  } catch {
    // 저장소를 못 쓰면 이번 방문부터 적는다.
  }
}

function save() {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ trail, position }))
  } catch {
    // 저장 공간을 쓸 수 없어도 이동은 막지 않는다.
  }
}

export function recordLocation(action: NavigationType, location: Entry) {
  restore()
  const entry = { key: location.key, pathname: location.pathname }
  // 같은 항목을 두 번 받는 경우(StrictMode의 이펙트 재실행)는 아무것도 하지 않는다.
  if (trail[position]?.key === entry.key && trail[position]?.pathname === entry.pathname) return
  if (action === 'PUSH' && position >= 0) {
    trail = [...trail.slice(0, position + 1), entry]
    position = trail.length - 1
  } else if (action === 'REPLACE' && position >= 0) {
    trail = trail.map((item, index) => (index === position ? entry : item))
  } else {
    const found = trail.findIndex((item) => item.key === entry.key && item.pathname === entry.pathname)
    if (found >= 0) {
      position = found
    } else {
      trail = [entry]
      position = 0
    }
  }
  if (trail.length > maxEntries) {
    const drop = trail.length - maxEntries
    trail = trail.slice(drop)
    position -= drop
  }
  save()
}

/** 지금 항목 바로 앞의 앱 내 항목. 모르면 `null`이다. */
export function previousEntry(): Entry | null {
  restore()
  return position > 0 ? trail[position - 1] ?? null : null
}

/** 테스트끼리 기록을 물려받지 않게 비운다. */
export function resetHistoryTrail() {
  trail = []
  position = -1
  restored = true
  try { sessionStorage.removeItem(storageKey) } catch { /* 비울 저장소가 없다 */ }
}

/** 라우터 이동을 받아 적는다. 모든 라우트가 받아야 해서 `App`이 한 번 단다. */
export function useHistoryTrail() {
  const location = useLocation()
  const action = useNavigationType()
  useLayoutEffect(() => {
    recordLocation(action, { key: location.key, pathname: location.pathname })
  }, [action, location.key, location.pathname])
}
