import { useSearchParams } from 'react-router'
import { USE_REAL_API } from '../config/runtime'
import ApiCheckoutPage from './ApiCheckoutPage'
import CheckoutPage from './CheckoutPage'
import OffersPage from './OffersPage'

export default function CheckoutRoute() {
  const [params] = useSearchParams()
  // Never send an accepted offer through the public-price purchase endpoint.
  // 실제 API에서는 ApiCheckoutPage가 제안 쿼리를 보고 제안가 전용 purchase로만 보낸다.
  // 목업 결제 화면에는 제안가 경로가 없으므로 목업은 제안 확인 화면에 머문다.
  if (USE_REAL_API) return <ApiCheckoutPage />
  if (params.has('priceOfferId')) return <OffersPage checkout />
  return <CheckoutPage />
}
