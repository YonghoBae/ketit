import { priceOffersApi } from '../../api/priceOffers'
import { USE_MOCK_API } from '../../config/runtime'
import { createPreviewOffers } from './previewOffers'
export const offerWorkspace = USE_MOCK_API ? createPreviewOffers() : priceOffersApi
export type OfferWorkspace = typeof priceOffersApi
