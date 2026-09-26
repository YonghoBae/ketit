import type { PushEnableResult, PushSupport } from './pushSubscription'

/**
 * 푸시 상태별 안내 문구. 설정 화면의 토글과 채팅·결제 직후의 권유 카드가 같은 말을 쓴다 —
 * 따로 두면 같은 상태를 두 화면이 다르게 부른다.
 */
export const pushNotes: Record<Exclude<PushSupport, 'SUPPORTED'> | PushEnableResult, string> = {
  UNSUPPORTED: '이 브라우저는 푸시 알림을 지원하지 않습니다. 웹 알림함에서 확인해주세요.',
  NEEDS_INSTALL: '홈 화면에 추가한 뒤 그 아이콘으로 열면 푸시 알림을 받을 수 있습니다.',
  ENABLED: '이 기기로 알림을 받습니다',
  DENIED: '브라우저에서 알림을 차단했습니다. 브라우저 설정에서 허용해주세요.',
  UNCONFIGURED: '지금은 푸시 알림을 보낼 수 없습니다.',
}
