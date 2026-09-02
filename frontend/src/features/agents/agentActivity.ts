/**
 * 원본 agent-active (4508) `.activity` — 예약구매가 실시간으로 걸러낸 매물 기록.
 * 예약구매별로 나뉘며, 아직 아무것도 탐지하지 않은 조건은 행이 없다
 * (없는 활동을 지어내지 않는다).
 */
export type AgentActivity = {
  id: string
  title: string
  detail: string
  time: string
  /** 모든 조건을 충족해 매칭까지 간 탐지인지. 아니면 걸러낸 기록이다. */
  matched: boolean
}

export const agentActivity: Record<string, AgentActivity[]> = {
  'agent-1': [
    {
      id: 'act-1',
      title: '상한가 초과 필터링',
      detail: '158,000원 · 8/27 회차 R석 2층 (희망가 150,000원 초과)',
      time: '3분 전',
      matched: false,
    },
    {
      id: 'act-2',
      title: '판매자 평점 미달',
      detail: '145,000원 · 판매자 ★3.2 (조건: ★4.0 이상)',
      time: '19분 전',
      matched: false,
    },
    {
      id: 'act-3',
      title: '모든 조건 충족 티켓 발견!',
      detail: '148,000원 · 정가(16만) 이하 · 2매 연석 보증 · 판매자 ★4.8',
      time: '방금',
      matched: true,
    },
  ],
  // 감시 중인 예약구매의 탐지 기록. 마지막 행이 `agentMatches`의 `match-2` —
  // 매칭이 있는데 탐지 기록이 없으면 화면이 앞뒤가 맞지 않는다.
  'agent-2': [
    {
      id: 'act-4',
      title: '상한가 초과 필터링',
      detail: '134,000원 · 9/5(금) 회차 스탠딩 (희망가 130,000원 초과)',
      time: '5분 전',
      matched: false,
    },
    {
      id: 'act-5',
      title: '수량 조건 불일치',
      detail: '128,000원 · 2매 일괄 양도만 가능 (조건: 1매)',
      time: '22분 전',
      matched: false,
    },
    {
      id: 'act-6',
      title: '모든 조건 충족 티켓 발견!',
      detail: '121,000원 · 정가(132,000원) 이하 · 스탠딩 A구역 1매',
      time: '방금',
      matched: true,
    },
  ],
}
