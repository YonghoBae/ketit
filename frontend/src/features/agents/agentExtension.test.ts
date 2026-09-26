import { describe, expect, it } from 'vitest'
import { planExtension } from './agentExtension'

const NOW = Date.parse('2026-09-25T12:00:00+09:00')
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString()

describe('planExtension', () => {
  // 버그: `지금 + 1시간`을 보내 2시간 50분 남은 자동구매가 1시간으로 줄었다.
  it('지금이 아니라 현재 만료에 1시간을 더한다', () => {
    expect(planExtension(at(170), NOW)).toEqual({ ok: true, expiresAt: new Date(at(230)), capped: false })
  })

  it('이미 지난 만료는 지금부터 센다', () => {
    expect(planExtension(at(-5), NOW)).toEqual({ ok: true, expiresAt: new Date(at(60)), capped: false })
  })

  it('지금부터 24시간을 넘으면 24시간으로 자른다', () => {
    expect(planExtension(at(23 * 60 + 30), NOW)).toEqual({ ok: true, expiresAt: new Date(at(24 * 60)), capped: true })
  })

  it('이미 24시간이면 연장하지 않는다', () => {
    expect(planExtension(at(24 * 60), NOW)).toEqual({ ok: false, reason: 'MAX_WINDOW' })
    // 서버가 준 값이 상한보다 뒤여도 만료를 줄이는 요청을 만들지 않는다.
    expect(planExtension(at(25 * 60), NOW)).toEqual({ ok: false, reason: 'MAX_WINDOW' })
  })

  it('공연 마지막 회차 시작이 24시간보다 이르면 그게 상한이다', () => {
    expect(planExtension(at(100), NOW, at(130))).toEqual({ ok: true, expiresAt: new Date(at(130)), capped: true })
    expect(planExtension(at(130), NOW, at(130))).toEqual({ ok: false, reason: 'FINAL_SESSION' })
  })

  it('마지막 회차가 24시간 뒤라면 24시간 상한이 이긴다', () => {
    expect(planExtension(at(24 * 60), NOW, at(30 * 60))).toEqual({ ok: false, reason: 'MAX_WINDOW' })
  })

  it('분 단위로 내려 상한을 넘지 않는다', () => {
    const plan = planExtension(NOW + 90_500, NOW)
    expect(plan.ok && plan.expiresAt.getTime() % 60_000).toBe(0)
    const capped = planExtension(NOW + 23 * 3_600_000 + 30_500, NOW)
    expect(capped.ok && capped.expiresAt.getTime()).toBeLessThanOrEqual(NOW + 24 * 3_600_000)
  })
})
