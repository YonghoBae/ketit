import { USE_MOCK_API } from '../../config/runtime'
import { previewListingWorkspace } from './previewListingWorkspace'
import { realListingWorkspace } from './listingWorkspace'
export const listingWorkspace = USE_MOCK_API ? previewListingWorkspace : realListingWorkspace
