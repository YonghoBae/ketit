const TOSS_SCRIPT_ID = 'ketit-toss-payments-sdk'
const TOSS_SCRIPT_URL = 'https://js.tosspayments.com/v2/standard'

type TossWidgets = {
  setAmount(input: { currency: 'KRW'; value: number }): Promise<void>
  renderPaymentMethods(input: { selector: string; variantKey: 'DEFAULT' }): Promise<unknown>
  requestPayment(input: {
    orderId: string
    orderName: string
    successUrl: string
    failUrl: string
    customerEmail?: string
    customerName?: string
    customerMobilePhone?: string
  }): Promise<void>
}

type TossPaymentsFactory = (clientKey: string) => { widgets(input: { customerKey: string }): TossWidgets }

declare global { interface Window { TossPayments?: TossPaymentsFactory } }

/**
 * 로드가 끝나지 않는 경우의 상한. 연결은 받아 주고 응답을 주지 않는 CDN은 {@code error}
 * 이벤트를 내지 않아, 이게 없으면 결제 버튼이 오류 문구도 없이 영원히 비활성으로 남는다.
 */
const LOAD_TIMEOUT_MS = 15_000

/** 도는 중인 로드. 같은 시각의 여러 호출이 스크립트를 두 번 심지 않게 한다. */
let pending: Promise<void> | null = null

/**
 * 스크립트를 새로 심는다.
 *
 * <p><b>실패하면 태그를 지운다.</b> 남겨 두면 다음 호출이 그 죽은 태그를 찾아 이미 끝난
 * {@code load}/{@code error} 이벤트를 기다리게 되고, 그 Promise는 영원히 settle되지 않는다.
 * 광고차단·CSP·일시적 CDN 실패로 첫 로드가 실패하면 그 뒤로는 무엇을 해도 결제창이
 * 뜨지 않던 것이 이 때문이다.
 */
function insertScript(): Promise<void> {
  document.getElementById(TOSS_SCRIPT_ID)?.remove()
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.id = TOSS_SCRIPT_ID
    script.src = TOSS_SCRIPT_URL
    let timer: ReturnType<typeof setTimeout>
    const fail = () => {
      clearTimeout(timer)
      script.remove()
      reject(new Error('결제창을 불러오지 못했습니다.'))
    }
    timer = setTimeout(fail, LOAD_TIMEOUT_MS)
    script.onload = () => { clearTimeout(timer); resolve() }
    script.onerror = fail
    document.head.append(script)
  })
}

async function loadScript(): Promise<void> {
  if (window.TossPayments) return
  // 실패한 로드는 붙들지 않는다 — pending을 비워 둬야 다음 호출이 다시 심는다.
  pending ??= insertScript().finally(() => { pending = null })
  await pending
}

export async function mountTossWidget(input: { clientKey: string; customerKey: string; amount: number; selector: string }): Promise<TossWidgets> {
  await loadScript()
  if (!window.TossPayments) throw new Error('결제창 초기화에 실패했습니다.')
  const widgets = window.TossPayments(input.clientKey).widgets({ customerKey: input.customerKey })
  await widgets.setAmount({ currency: 'KRW', value: input.amount })
  await widgets.renderPaymentMethods({ selector: input.selector, variantKey: 'DEFAULT' })
  return widgets
}
