import { accountApi } from './account'
import { apiRequest, toQuery, type Page } from './client'
import type { SellerStatus, UserProfile } from './types'

export type PublicProfile = Pick<UserProfile, 'id' | 'nickname' | 'reviewScore' | 'encoreVibeScore' | 'sellerStatus' | 'sellerCancelledOrderCount' | 'profileImageUrl'>
export type SellerViolation = { id: number; type: 'FALSE_ADJACENCY'; sequenceNo: number; disputeId: number; resolvedBy: number; suspendedUntil: string | null; createdAt: string }
export type ViolationPage = Page<SellerViolation> & { sellerStatus: SellerStatus; sellSuspendedUntil: string | null }

// Copy only the public contract, even if a server accidentally includes private fields.
export function publicFields(profile: PublicProfile): PublicProfile {
  const { id, nickname, reviewScore, encoreVibeScore, sellerStatus, sellerCancelledOrderCount, profileImageUrl } = profile
  return { id, nickname, reviewScore, encoreVibeScore, sellerStatus, sellerCancelledOrderCount, profileImageUrl }
}

export const profilesApi = {
  me: accountApi.me,
  updateMe: accountApi.updateMe,
  uploadProfileImage: accountApi.uploadProfileImage,
  deleteProfileImage: accountApi.deleteProfileImage,
  publicProfile: async (id: number) => publicFields(await apiRequest<PublicProfile>(`/api/users/${id}`)),
  violations: (token: string, userId: number, cursor?: string) => apiRequest<ViolationPage>(`/api/users/${userId}/violations${toQuery({ limit: 20, cursor })}`, { token }),
}
