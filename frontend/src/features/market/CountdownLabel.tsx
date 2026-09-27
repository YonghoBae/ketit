import { useEffect, useState } from 'react'
import { ddayLabel } from './ddayLabel'

// 배너는 무한 순환을 위해 카드를 세 벌 그리므로 카운트다운도 한 화면에 여럿 뜬다.
// 개수만큼 타이머를 두지 않고 1초 시계 하나를 나눠 쓴다. 구독자가 없으면 시계도 멈춘다 —
// 오늘 회차가 없는 날에는 1초 타이머가 아예 돌지 않는다.
const listeners = new Set<(now: number) => void>()
let timer: number | null = null

function subscribe(listener: (now: number) => void) {
  listeners.add(listener)
  if (timer === null) {
    timer = window.setInterval(() => {
      const now = Date.now()
      listeners.forEach((notify) => notify(now))
    }, 1000)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && timer !== null) {
      window.clearInterval(timer)
      timer = null
    }
  }
}

/**
 * 당일 회차의 `HH:MM:SS`. 초마다 이 글자만 다시 그린다 — 예전에는 배너 전체가 1초 상태를
 * 들고 있어 카드 30장(열 장 × 세 벌)이 매초 다시 그려졌다. 탭을 오래 열어 두면 타이머가
 * 늦춰지므로 다시 보일 때도 맞춘다.
 */
export default function CountdownLabel({ startsAt }: { startsAt: string }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') setNow(Date.now()) }
    const unsubscribe = subscribe(setNow)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  return <>{ddayLabel(startsAt, now)}</>
}
