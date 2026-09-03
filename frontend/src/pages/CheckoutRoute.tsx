import { useSearchParams } from 'react-router'
import { USE_REAL_API } from '../config/runtime'
import ApiCheckoutPage from './ApiCheckoutPage'
import CheckoutPage from './CheckoutPage'
import OffersPage from './OffersPage'

export default function CheckoutRoute() {
  const [params] = useSearchParams()
  // Never send an accepted offer through the public-price purchase endpoint.
  if (params.has('priceOfferId')) return <OffersPage checkout />
  return USE_REAL_API ? <ApiCheckoutPage /> : <CheckoutPage />
}
