import { useEffect, useRef, useState } from 'react'
import type { Listing } from '../../api/types'
import { won } from '../../data/mockData'
import { atFloor, countdown, presentation } from '../home-dutch/model'

type Dutch = NonNullable<Listing['dutch']>

/**
 * `pricedAt` 기준 서버 시각을 1초마다 센다. 홈 구획(`HomeDutchSection`)과 같은 보정이다 —
 * 기기 시계가 몇 분 틀려도 countdown은 서버 시각으로 0이 된다. `pricedAt`이 없으면 보정 없이
 * 기기 시각을 쓴다.
 */
function useServerNow(pricedAt: string | undefined) {
  const [now, setNow] = useState(Number.NaN)
  useEffect(() => {
    const priced = pricedAt ? Date.parse(pricedAt) : Number.NaN
    const offset = Number.isFinite(priced) ? priced - Date.now() : 0
    const tick = () => setNow(Date.now() + offset)
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [pricedAt])
  return now
}

/**
 * 자동인하 매물 상세의 가격 아래 블록. 일반 매물과 이 화면이 갈리는 곳이 여기다 —
 * 예전에는 `자동인하 중` 한 줄과 다음 인하 **시각**만 적어, 정보는 있어도 가격이 움직인다는
 * 감각이 없었다. 홈 카드가 초 단위로 세는데 상세는 멈춰 있었다.
 *
 * **가격은 서버가 준 값만 그린다**(`home-dutch/README.md`). 0초가 되면 `onDue`로 상세를 다시
 * 읽고, 새 응답이 올 때까지 `가격 확인 중`이다. 실패하면 값을 추정하지 않고 다시 확인 버튼을 둔다.
 *
 * **바닥 금액(`floorPrice`)은 적지 않는다.** 앱 어디에서도 찍지 않는 값이다(`DutchCard`).
 *
 * 세 상태가 모두 같은 두 줄을 쓴다 — 상태가 바뀔 때 아래 내용이 들썩이지 않게 한다.
 */
export default function DutchPriceBlock({ dutch, pricedAt, onDue }: {
  dutch: Dutch
  pricedAt?: string
  onDue: () => Promise<boolean>
}) {
  const serverNow = useServerNow(pricedAt)
  const state = presentation(dutch, serverNow)
  const [failed, setFailed] = useState(false)
  // 같은 경계를 몇 번째로 묻는지. 요청 키가 `경계#회차`라 회차가 오르면 같은 경계도 다시 묻는다.
  const [attempt, setAttempt] = useState(0)
  const requested = useRef<string | null>(null)
  const floor = atFloor(dutch)

  useEffect(() => {
    const key = `${dutch.nextDropAt}#${attempt}`
    if (!state.due || failed || requested.current === key) return
    requested.current = key
    let again: number | undefined
    void onDue().then((ok) => {
      if (!ok) { setFailed(true); return }
      // 서버의 틱보다 아주 조금 먼저 물었다면 같은 경계가 그대로 온다. 2초 뒤 한 번 더 묻게 둔다.
      // 경계가 이미 바뀌었다면 새 키라 이 회차 증가는 아무것도 다시 부르지 않는다.
      again = window.setTimeout(() => setAttempt((value) => value + 1), 2000)
    })
    return () => window.clearTimeout(again)
  }, [state.due, failed, attempt, dutch.nextDropAt, onDue])

  const retry = () => {
    setFailed(false)
    setAttempt((value) => value + 1)
  }

  if (floor) {
    return <section aria-labelledby="dutch-title" className="mt-3 rounded-md border border-line bg-soft p-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="dutch-title" className="text-xs font-bold text-ink-secondary">자동인하 종료</h3>
        <span className="text-lg font-extrabold leading-tight text-ink">최저가</span>
      </div>
      <p className="mt-1 text-sm text-ink-secondary">더 내려가지 않는 가격이에요.</p>
    </section>
  }

  return <section aria-labelledby="dutch-title" className="mt-3 rounded-md border border-orange bg-orange-soft p-3">
    <div className="flex items-baseline justify-between gap-3">
      <h3 id="dutch-title" className="text-xs font-bold text-ink">다음 인하까지</h3>
      {/* 매초 바뀌는 값이라 aria-live를 걸지 않는다. 가격이 실제로 내려간 순간만 페이지가 알린다. */}
      <span className="text-lg font-extrabold leading-tight text-ink tabular-nums">
        {failed ? '확인 실패' : state.remaining ? countdown(state.remaining) : state.label}
      </span>
    </div>
    {failed
      ? <p className="mt-1 flex items-center justify-between gap-3 text-sm text-ink">새 가격을 받지 못했어요.<button type="button" onClick={retry} className="-my-2 inline-flex min-h-11 items-center font-bold text-ink underline">다시 확인</button></p>
      : <p className="mt-1 text-sm text-ink">다음 가격 <b className="tabular-nums">{dutch.nextUnitPrice == null ? '-' : won(dutch.nextUnitPrice)}</b></p>}
  </section>
}
