/**
 * Encore Vibe 객석 반응 등급(`ACC-VIBE-002`). **점수는 서버 값을 그대로 쓰고, 여기서는 구간만 나눈다.**
 * 점수를 프론트에서 다시 계산하지 않는다 — 가감치 표는 설명용이다(`ACC-VIBE-001`).
 */
export type VibeTier = { name: string; min: number; max: number }

export const VIBE_TIERS: readonly VibeTier[] = [
  { name: '조용한 객석', min: 0, max: 39 },
  { name: '박수', min: 40, max: 59 },
  { name: '환호', min: 60, max: 79 },
  { name: '앵콜', min: 80, max: 100 },
]

/** 리뷰 별점별 가감치(`ACC-VIBE-001`). 화면 설명에만 쓴다. */
export const VIBE_DELTAS: readonly { stars: number; delta: number }[] = [
  { stars: 1, delta: -5 },
  { stars: 2, delta: -3 },
  { stars: 3, delta: 0 },
  { stars: 4, delta: 3 },
  { stars: 5, delta: 5 },
]

export const VIBE_BASELINE = 50

/** 범위를 벗어난 값이 와도 양 끝 등급으로 붙인다 — 서버가 0~100으로 자르므로 표시만 방어한다. */
export function vibeTier(score: number): VibeTier {
  return VIBE_TIERS.find(tier => score <= tier.max) ?? VIBE_TIERS[VIBE_TIERS.length - 1]
}

/** `+3`·`−5`·`0`. 음수는 하이픈이 아니라 마이너스 기호로 쓴다. */
export function formatVibeDelta(delta: number) {
  return delta > 0 ? `+${delta}` : delta < 0 ? `−${-delta}` : '0'
}
