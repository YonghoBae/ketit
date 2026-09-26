import { accountApi, type NotificationItem } from '../../api/account'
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

export type NotificationInboxWorkspace = Pick<typeof accountApi,
  'notifications' | 'readNotification' | 'readAllNotifications' | 'deleteNotification' | 'deleteReadNotifications'>

/**
 * 서버 없는 미리보기의 알림함. 헤더 종과 알림함 화면이 같은 목록을 본다.
 *
 * 처음 목록은 읽은 알림뿐이다 — 안 읽은 알림을 넣으면 미리보기의 모든 화면에서 종에 빨간 점이
 * 뜬다. 읽은 알림 삭제(ACC-NOTIF-002)와 건별 삭제는 이 목록으로 시연한다.
 */
export function createNotificationInboxPreview(seed: NotificationItem[] = previewNotifications()): NotificationInboxWorkspace {
  let items = seed.map((item) => ({ ...item }))
  const visibleUnread = () => items.filter((item) => !item.readAt)
  const counts = () => {
    const unread = visibleUnread()
    const chat = unread.filter((item) => item.type === 'CHAT_MESSAGE_RECEIVED').length
    return { unreadCount: unread.length, unreadTransactionCount: unread.length - chat, unreadChatCount: chat }
  }
  return {
    notifications: async (_token, options = {}) => {
      const category = options.category ?? 'ALL'
      const found = items
        .filter((item) => !options.unreadOnly || !item.readAt)
        .filter((item) => category === 'ALL' || (category === 'CHAT') === (item.type === 'CHAT_MESSAGE_RECEIVED'))
        .slice(0, options.limit ?? 20)
      return { items: found, nextCursor: null, hasNext: false, ...counts() }
    },
    readNotification: async (_token, id) => {
      const readAt = new Date().toISOString()
      items = items.map((item) => item.id === id && !item.readAt ? { ...item, readAt } : item)
      const found = items.find((item) => item.id === id)
      return { id, readAt: found?.readAt ?? readAt, unreadCount: counts().unreadCount }
    },
    readAllNotifications: async () => {
      const readAt = new Date().toISOString()
      items = items.map((item) => item.readAt ? item : { ...item, readAt })
      return { unreadCount: 0 }
    },
    deleteNotification: async (_token, id) => {
      items = items.filter((item) => item.id !== id)
      return { unreadCount: counts().unreadCount }
    },
    deleteReadNotifications: async () => {
      const before = items.length
      items = items.filter((item) => !item.readAt)
      return { deletedCount: before - items.length, unreadCount: counts().unreadCount }
    },
  }
}

function previewNotifications(): NotificationItem[] {
  return [
    { id: 2, type: 'ORDER_CONFIRMED', refId: null, path: null, title: '구매가 확정되었습니다', body: '거래가 마무리되었어요. 리뷰를 남겨 주세요.', readAt: '2026-09-03T09:20:00+09:00', createdAt: '2026-09-03T09:10:00+09:00' },
    { id: 1, type: 'SETTLEMENT_PAID', refId: null, path: null, title: '정산이 완료되었습니다', body: '구매확정된 주문의 정산 이체가 완료되었습니다.', readAt: '2026-09-02T18:30:00+09:00', createdAt: '2026-09-02T18:00:00+09:00' },
  ]
}

export const notificationInboxWorkspace: NotificationInboxWorkspace = USE_MOCK_API
  ? createNotificationInboxPreview()
  : accountApi
