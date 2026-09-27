import type { AutomaticPurchase } from '../../api/commerce'

/**
 * 한 공연에 진행 중인 자동구매는 회원당 하나다(`AP-REG-010`). 등록·재등록이 이 코드로 409를 받는다.
 * 기존 것을 고치거나 취소하면 다시 걸 수 있으므로 문구는 그 두 행동을 가리킨다.
 */
export const ONE_PER_PERFORMANCE_CODE = 'AGENT_ALREADY_ACTIVE_FOR_PERFORMANCE'
export const ONE_PER_PERFORMANCE_MESSAGE = '이 공연엔 이미 자동구매가 걸려 있어요. 목록에서 조건을 바꾸거나 취소한 뒤 다시 등록해 주세요.'

/** 개수에 드는 상태. 목록의 `진행 중` 탭과 같은 둘이고, 종결 상태는 세지 않는다. */
export const IN_PROGRESS_STATUSES: AutomaticPurchase['status'][] = ['ACTIVE', 'PAYMENT_PENDING']
