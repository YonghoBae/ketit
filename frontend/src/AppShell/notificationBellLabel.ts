export function notificationLabel(unreadCount: number) {
  return unreadCount > 0 ? `알림, 읽지 않은 알림 ${unreadCount}개` : '알림'
}
