import type { AutomaticPurchase } from '../../api/commerce'

const won = (value: number) => `${value.toLocaleString('ko-KR')}원`

const SEAT_TYPE: Record<string, string> = { RESERVED: '지정석', STANDING: '스탠딩' }
const DELIVERY: Record<string, string> = {
  PIN: 'PIN', ONSITE: '현장 전달', SHIPPING: '배송', OTHER: '직접 협의',
}

/**
 * 카드에 싣는 조건 칩. **가격과 매수가 앞의 둘이다** — 색을 쓰지 않고 순서와 굵기로만
 * 강조하므로 이 순서가 곧 우선순위다(설계 §3.3).
 *
 * 고르지 않은 조건은 칩을 만들지 않는다. 카드에서는 "제한 없음"을 아홉 번 적는 것보다
 * 없는 편이 읽힌다 — 전체 목록은 시트가 맡는다.
 */
export function conditionChips(agent: AutomaticPurchase): string[] {
  const chips = [`${won(agent.maxUnitPrice)} 이하`, `${agent.quantity}매`]
  chips.push(agent.sessionId === null ? '전체 회차' : `회차 #${agent.sessionId}`)
  if (agent.seatType) chips.push(SEAT_TYPE[agent.seatType] ?? agent.seatType)
  if (agent.seatGrades.length) chips.push(agent.seatGrades.join('·'))
  if (agent.floors.length) chips.push(`${agent.floors.join('·')}층`)
  if (agent.maxFrontNumber !== null) chips.push(`앞번호 ${agent.maxFrontNumber} 이하`)
  if (agent.adjacentOnly) chips.push('연석만')
  if (agent.deliveryMethods.length) chips.push(agent.deliveryMethods.map((m) => DELIVERY[m] ?? m).join('·'))
  if (agent.minSellerReviewScore !== null) chips.push(`★${agent.minSellerReviewScore.toFixed(1)} 이상`)
  return chips
}

/**
 * 시트에 싣는 라벨–값. **고르지 않은 조건도 남긴다** — 카드와 반대다. 시트는 "내가 뭘
 * 걸었나"를 확인하는 자리라, 빠진 줄이 있으면 안 정한 건지 못 본 건지 알 수 없다.
 */
export function conditionRows(agent: AutomaticPurchase): { label: string; value: string }[] {
  const none = '제한 없음'
  return [
    { label: '장당 상한', value: won(agent.maxUnitPrice) },
    { label: '매수', value: agent.adjacentOnly ? `${agent.quantity}매 · 연석만` : `${agent.quantity}매` },
    { label: '회차', value: agent.sessionId === null ? '전체 회차' : `회차 #${agent.sessionId}` },
    { label: '좌석 형태', value: agent.seatType ? (SEAT_TYPE[agent.seatType] ?? agent.seatType) : none },
    { label: '좌석 등급', value: agent.seatGrades.length ? agent.seatGrades.join(' · ') : none },
    { label: '층', value: agent.floors.length ? `${agent.floors.join(' · ')}층` : none },
    { label: '앞번호', value: agent.maxFrontNumber !== null ? `${agent.maxFrontNumber}번 이하` : none },
    { label: '거래방식', value: agent.deliveryMethods.length ? agent.deliveryMethods.map((m) => DELIVERY[m] ?? m).join(' · ') : none },
    { label: '판매자 평점', value: agent.minSellerReviewScore !== null ? `★ ${agent.minSellerReviewScore.toFixed(1)} 이상` : none },
  ]
}
