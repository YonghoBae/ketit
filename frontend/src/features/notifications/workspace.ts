import { accountApi } from '../../api/account'
import { USE_MOCK_API } from '../../config/runtime'
import { currentSubscription, disablePush, enablePush, pushPermission, pushSupport, warmPushKey } from './pushSubscription'

export type PushWorkspace = {
  pushSupport: typeof pushSupport
  pushPermission: typeof pushPermission
  currentSubscription: typeof currentSubscription
  enablePush: typeof enablePush
  disablePush: typeof disablePush
  warmPushKey: typeof warmPushKey
}

/**
 * 목업에서 실제 브라우저 구독과 서버 등록을 하지 않는다. 미리보기에서 알림 권한을
 * 묻고 VAPID 키를 부르면 서버 없는 시연이 오류로 끝난다.
 */
export function createPushPreview(): PushWorkspace {
  let subscribed = false
  return {
    pushSupport: () => 'SUPPORTED',
    // 미리보기는 브라우저 권한을 건드리지 않는다. 구독을 켜면 허용한 것으로 본다.
    pushPermission: () => (subscribed ? 'granted' : 'default'),
    currentSubscription: async () => (subscribed ? ({ endpoint: 'https://push.example/preview' } as PushSubscription) : null),
    enablePush: async () => { subscribed = true; return 'ENABLED' },
    disablePush: async () => { subscribed = false },
    warmPushKey: () => {},
  }
}

export const pushWorkspace: PushWorkspace = USE_MOCK_API
  ? createPushPreview()
  : { pushSupport, pushPermission, currentSubscription, enablePush, disablePush, warmPushKey }

export type NotificationSettingsWorkspace = Pick<typeof accountApi, 'notificationSettings' | 'updateNotificationSettings'>

export function createNotificationSettingsPreview(): NotificationSettingsWorkspace {
  // 서버는 행이 없으면 false를 준다(docs/api/account-api.md). 미리보기가 켜짐으로
  // 시작하면 실제 신규 사용자에게 없는 상태를 시연하게 된다.
  let sms = false
  return {
    notificationSettings: async () => ({ sms }),
    updateNotificationSettings: async (_token, body) => { sms = body.sms; return { sms } },
  }
}

export const notificationSettingsWorkspace: NotificationSettingsWorkspace = USE_MOCK_API
  ? createNotificationSettingsPreview()
  : accountApi

export type NotificationInboxWorkspace = Pick<typeof accountApi, 'notifications'>

export const notificationInboxWorkspace: NotificationInboxWorkspace = USE_MOCK_API
  ? { notifications: async () => ({ items: [], nextCursor: null, hasNext: false, unreadCount: 0, unreadTransactionCount: 0, unreadChatCount: 0 }) }
  : accountApi
