import { ApiError } from '../../api/client'
import { profilesApi, publicFields, type ViolationPage } from '../../api/profiles'
import type { UserProfile } from '../../api/types'
import { USE_MOCK_API } from '../../config/runtime'

export type ProfileWorkspace = typeof profilesApi
export function createPreviewProfiles(): ProfileWorkspace {
  let me: UserProfile = { id: 733, nickname: '제이엠', email: 'preview@example.com', phoneNumber: null, phoneVerified: false, reviewScore: null, encoreVibeScore: 50, pointBalance: 0, sellerStatus: 'ACTIVE', sellSuspendedUntil: null, sellerCancelledOrderCount: 0, reactivationPendingListingCount: 0, version: 0 }
  return {
    me: async () => structuredClone(me),
    updateMe: async (_token, body) => {
      if (body.version !== me.version) throw new ApiError(409, 'VERSION_CONFLICT', '프로필이 변경되었습니다.')
      if ([...body.nickname].length < 1 || [...body.nickname].length > 30) throw new ApiError(422, 'VALIDATION_FAILED', '닉네임은 1~30자입니다.')
      if (body.nickname === '다른판매자') throw new ApiError(409, 'NICKNAME_DUPLICATE', '이미 사용 중인 닉네임입니다.')
      me = { ...me, nickname: body.nickname, version: me.version + 1 }
      return structuredClone(me)
    },
    publicProfile: async (id) => {
      if (id === me.id) return publicFields(me)
      if (id === 734) return { id, nickname: '다른판매자', reviewScore: 4.25, encoreVibeScore: 62, sellerStatus: 'TEMPORARILY_SUSPENDED', sellerCancelledOrderCount: 2 }
      throw new ApiError(404, 'USER_NOT_FOUND', '판매자를 찾을 수 없습니다.')
    },
    violations: async (_token, id): Promise<ViolationPage> => {
      if (id !== me.id) throw new ApiError(403, 'FORBIDDEN', '본인 내역만 확인할 수 있습니다.')
      return { items: [], nextCursor: null, hasNext: false, sellerStatus: me.sellerStatus, sellSuspendedUntil: me.sellSuspendedUntil }
    },
  }
}
export const profileWorkspace = USE_MOCK_API ? createPreviewProfiles() : profilesApi
