import { ApiError } from '../../api/client'
import { profilesApi, publicFields, type ViolationPage } from '../../api/profiles'
import type { UserProfile } from '../../api/types'
import { USE_MOCK_API } from '../../config/runtime'

export type ProfileWorkspace = typeof profilesApi
/**
 * 미리보기 사용자는 한 사람이다 — 리뷰(`features/reviews/workspace.ts`)·포인트(`features/points/workspace.ts`)
 * 목업과 같은 숫자를 써야 한다. 예전엔 셋이 따로 놀아 /my는 0P·리뷰 없음, /my/points는 70,000P,
 * /my 안의 리뷰 절은 21개로 한 화면에서 서로 달랐다. 나(4021)는 리뷰 없음·Encore Vibe 50·70,000P,
 * 733은 리뷰 21개·평점 4·Vibe 60인 다른 판매자다.
 */
export function createPreviewProfiles(): ProfileWorkspace {
  let me: UserProfile = { id: 4021, nickname: '제이엠', email: 'preview@example.com', phoneNumber: null, phoneVerified: false, reviewScore: null, encoreVibeScore: 50, pointBalance: 70000, sellerStatus: 'ACTIVE', sellSuspendedUntil: null, sellerCancelledOrderCount: 0, reactivationPendingListingCount: 0, version: 0, profileImageUrl: null }
  return {
    me: async () => structuredClone(me),
    updateMe: async (_token, body) => {
      if (body.version !== me.version) throw new ApiError(409, 'VERSION_CONFLICT', '프로필이 변경되었습니다.')
      if ([...body.nickname].length < 1 || [...body.nickname].length > 30) throw new ApiError(422, 'VALIDATION_FAILED', '닉네임은 1~30자입니다.')
      if (body.nickname === '다른판매자') throw new ApiError(409, 'NICKNAME_DUPLICATE', '이미 사용 중인 닉네임입니다.')
      me = { ...me, nickname: body.nickname, version: me.version + 1 }
      return structuredClone(me)
    },
    uploadProfileImage: async (_token, file) => {
      if (file.size > 5 * 1024 * 1024) throw new ApiError(422, 'IMAGE_TOO_LARGE', '이미지는 5MB 이하여야 합니다.')
      if (file.type !== 'image/jpeg' && file.type !== 'image/png') throw new ApiError(422, 'IMAGE_TYPE_NOT_ALLOWED', 'JPEG 또는 PNG 이미지만 허용합니다.')
      // 미리보기에는 서버가 없다. 브라우저가 들고 있는 파일을 그대로 가리킨다.
      me = { ...me, profileImageUrl: URL.createObjectURL(file), version: me.version + 1 }
      return { profileImageUrl: me.profileImageUrl!, version: me.version }
    },
    deleteProfileImage: async () => {
      // 실제 서버는 삭제 시 version을 올리지 않는다 — 목업도 그대로 맞춘다.
      me = { ...me, profileImageUrl: null }
    },
    publicProfile: async (id) => {
      if (id === me.id) return publicFields(me)
      if (id === 733) return { id, nickname: '예시 판매자', reviewScore: 4, encoreVibeScore: 60, sellerStatus: 'ACTIVE', sellerCancelledOrderCount: 0, profileImageUrl: null }
      if (id === 734) return { id, nickname: '다른판매자', reviewScore: 4.25, encoreVibeScore: 62, sellerStatus: 'TEMPORARILY_SUSPENDED', sellerCancelledOrderCount: 2, profileImageUrl: null }
      throw new ApiError(404, 'USER_NOT_FOUND', '판매자를 찾을 수 없습니다.')
    },
    violations: async (_token, id): Promise<ViolationPage> => {
      if (id !== me.id) throw new ApiError(403, 'FORBIDDEN', '본인 내역만 확인할 수 있습니다.')
      return { items: [], nextCursor: null, hasNext: false, sellerStatus: me.sellerStatus, sellSuspendedUntil: me.sellSuspendedUntil }
    },
  }
}
export const profileWorkspace = USE_MOCK_API ? createPreviewProfiles() : profilesApi
