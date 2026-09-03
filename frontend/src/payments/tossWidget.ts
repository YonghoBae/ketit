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

async function loadScript(): Promise<void> {
  if (window.TossPayments) return
  const existing = document.getElementById(TOSS_SCRIPT_ID) as HTMLScriptElement | null
  if (existing) {
    await new Promise<void>((resolve, reject) => {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('결제창을 불러오지 못했습니다.')), { once: true })
    })
    return
  }
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.id = TOSS_SCRIPT_ID
    script.src = TOSS_SCRIPT_URL
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('결제창을 불러오지 못했습니다.'))
    document.head.append(script)
  })
}

export async function mountTossWidget(input: { clientKey: string; customerKey: string; amount: number; selector: string }): Promise<TossWidgets> {
  await loadScript()
  if (!window.TossPayments) throw new Error('결제창 초기화에 실패했습니다.')
  const widgets = window.TossPayments(input.clientKey).widgets({ customerKey: input.customerKey })
  await widgets.setAmount({ currency: 'KRW', value: input.amount })
  await widgets.renderPaymentMethods({ selector: input.selector, variantKey: 'DEFAULT' })
  return widgets
}
