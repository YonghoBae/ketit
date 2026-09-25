import { describe, expect, it, vi } from 'vitest'
import { RESTORE_TIMEOUT_MS, restoreScroll, type ScrollEnvironment } from './restoreScroll'

/** 프레임을 손으로 넘기는 가짜 브라우저. 문서 높이와 시계를 테스트가 정한다. */
function fakeBrowser(initialMaxScroll: number) {
  let maxScroll = initialMaxScroll
  let clock = 0
  let nextId = 1
  const frames = new Map<number, () => void>()
  const events = new EventTarget()
  const scrollTo = vi.fn<(top: number) => void>()
  const environment: ScrollEnvironment = {
    scrollTo,
    maxScroll: () => maxScroll,
    now: () => clock,
    requestFrame: (callback) => { const id = nextId++; frames.set(id, callback); return id },
    cancelFrame: (id) => { frames.delete(id) },
    events,
  }
  return {
    environment,
    scrollTo,
    events,
    pending: () => frames.size,
    setMaxScroll: (value: number) => { maxScroll = value },
    /** 16ms 흐른 뒤 대기 중인 프레임을 돌린다. */
    tick: () => {
      clock += 16
      const due = [...frames.values()]
      frames.clear()
      due.forEach((callback) => callback())
    },
    advance: (ms: number) => { clock += ms },
  }
}

describe('restoreScroll', () => {
  it('문서가 이미 충분히 길면 다음 프레임에 한 번 옮기고 끝낸다', () => {
    const browser = fakeBrowser(5000)
    restoreScroll(1200, browser.environment)
    expect(browser.scrollTo).not.toHaveBeenCalled()
    browser.tick()
    expect(browser.scrollTo).toHaveBeenCalledExactlyOnceWith(1200)
    expect(browser.pending()).toBe(0)
  })

  it('재조회 동안 문서가 짧으면 목표 높이에 닿을 때까지 기다렸다가 옮긴다', () => {
    // 로딩 화면만 있을 때: 문서가 목표보다 짧아 한 번에 옮기면 맨 위 근처로 잘린다.
    const browser = fakeBrowser(0)
    restoreScroll(1200, browser.environment)
    browser.tick()
    browser.tick()
    expect(browser.scrollTo).not.toHaveBeenCalled()
    browser.setMaxScroll(4800) // 목록이 그려졌다
    browser.tick()
    expect(browser.scrollTo).toHaveBeenCalledExactlyOnceWith(1200)
    expect(browser.pending()).toBe(0)
  })

  it('제한 시간이 지나도 문서가 짧으면 그 자리에서 한 번 옮기고 멈춘다', () => {
    const browser = fakeBrowser(300)
    restoreScroll(1200, browser.environment)
    browser.tick()
    browser.advance(RESTORE_TIMEOUT_MS)
    browser.tick()
    expect(browser.scrollTo).toHaveBeenCalledExactlyOnceWith(1200)
    expect(browser.pending()).toBe(0)
  })

  it.each(['wheel', 'touchstart', 'keydown', 'pointerdown'])('기다리는 동안 %s가 오면 사용자가 옮긴 자리를 빼앗지 않는다', (type) => {
    const browser = fakeBrowser(0)
    restoreScroll(1200, browser.environment)
    browser.tick()
    browser.events.dispatchEvent(new Event(type))
    browser.setMaxScroll(4800)
    browser.tick()
    expect(browser.scrollTo).not.toHaveBeenCalled()
    expect(browser.pending()).toBe(0)
  })

  it('다음 화면으로 넘어가 멈추면 더는 옮기지 않는다', () => {
    const browser = fakeBrowser(0)
    const stop = restoreScroll(1200, browser.environment)
    stop()
    browser.setMaxScroll(4800)
    browser.tick()
    expect(browser.scrollTo).not.toHaveBeenCalled()
  })

  it('맨 위(0)는 기다릴 것 없이 다음 프레임에 옮긴다', () => {
    const browser = fakeBrowser(-768) // jsdom처럼 문서가 뷰포트보다 짧다
    restoreScroll(0, browser.environment)
    browser.tick()
    expect(browser.scrollTo).toHaveBeenCalledExactlyOnceWith(0)
  })
})
