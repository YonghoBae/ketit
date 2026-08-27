/** 대화 한 줄에서 예약구매 조건을 읽는다. `지킬앤하이드 15만 원 이하` → `{ title, maxPrice }`. */
export type Condition = { title: string; maxPrice: number }

export function parseCondition(text: string): Condition {
  const m = text.match(/([\d,]+)\s*(만)?\s*원/)
  const amount = m ? Number(m[1].replace(/,/g, '')) : Number.NaN
  return {
    title: (m ? text.slice(0, m.index) : text)
      .trim()
      .replace(/(이하|이내|아래|정도)$/, '')
      .trim(),
    maxPrice: m && m[2] ? amount * 10000 : amount,
  }
}
