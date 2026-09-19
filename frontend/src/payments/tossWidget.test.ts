import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountTossWidget } from './tossWidget'

const SCRIPT_ID = 'ketit-toss-payments-sdk'

function script() {
  return document.getElementById(SCRIPT_ID) as HTMLScriptElement | null
}

/** 제공자 SDK가 window에 붙었다고 치고, 위젯 객체를 돌려준다. */
function installSdk() {
  const widgets = {
    setAmount: vi.fn().mockResolvedValue(undefined),
    renderPaymentMethods: vi.fn().mockResolvedValue(undefined),
    requestPayment: vi.fn().mockResolvedValue(undefined),
  }
  window.TossPayments = vi.fn(() => ({ widgets: () => widgets })) as never
  return widgets
}

const input = { clientKey: 'test_ck', customerKey: 'customer-1', amount: 10_000, selector: '#methods' }

describe('mountTossWidget', () => {
  beforeEach(() => {
    delete window.TossPayments
    script()?.remove()
  })
  afterEach(() => {
    vi.useRealTimers()
    delete window.TossPayments
    script()?.remove()
  })

  it('로드가 실패하면 죽은 script 태그를 남기지 않는다', async () => {
    const mounting = mountTossWidget(input)
    script()!.onerror!(new Event('error'))

    await expect(mounting).rejects.toThrow('결제창을 불러오지 못했습니다.')
    // 남아 있으면 다음 호출이 이미 끝난 이벤트를 기다리며 영원히 멈춘다.
    expect(script()).toBeNull()
  })

  it('한 번 실패해도 다시 시도하면 결제창이 뜬다', async () => {
    await expect((() => {
      const mounting = mountTossWidget(input)
      script()!.onerror!(new Event('error'))
      return mounting
    })()).rejects.toThrow()

    const retry = mountTossWidget(input)
    // 새 태그를 실제로 다시 심었다는 것 — 옛 태그를 기다리고 있다면 여기가 null이다.
    expect(script()).not.toBeNull()

    const widgets = installSdk()
    script()!.onload!(new Event('load'))

    await expect(retry).resolves.toBe(widgets)
    expect(widgets.setAmount).toHaveBeenCalledWith({ currency: 'KRW', value: 10_000 })
  })

  it('응답이 끝내 오지 않으면 기다리다 멈추지 않고 오류로 끝낸다', async () => {
    vi.useFakeTimers()
    const mounting = mountTossWidget(input)
    // 타이머를 돌리기 전에 거부를 받아 둔다 — 그 사이가 비면 unhandled rejection이 된다.
    const rejected = expect(mounting).rejects.toThrow('결제창을 불러오지 못했습니다.')
    expect(script()).not.toBeNull()

    // error 이벤트가 오지 않는 실패 — 연결은 받고 응답을 주지 않는 경우다.
    await vi.advanceTimersByTimeAsync(15_000)

    await rejected
    expect(script()).toBeNull()
  })

  it('같은 시각의 두 호출이 스크립트를 두 번 심지 않는다', async () => {
    const widgets = installSdk()
    delete window.TossPayments

    const first = mountTossWidget(input)
    const second = mountTossWidget(input)
    expect(document.querySelectorAll(`#${SCRIPT_ID}`)).toHaveLength(1)

    window.TossPayments = vi.fn(() => ({ widgets: () => widgets })) as never
    script()!.onload!(new Event('load'))

    await expect(first).resolves.toBe(widgets)
    await expect(second).resolves.toBe(widgets)
  })
})
