export const tileClass = (on: boolean) =>
  `grid content-start gap-1 rounded-md border p-4 text-left disabled:opacity-50 ${on ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink active:bg-soft'}`

export const fieldClass = 'min-h-12 w-full min-w-0 rounded-md border border-line bg-surface px-3 text-base text-ink tabular-nums disabled:bg-soft'

/** 'YYYY-MM-DDTHH:mm'(한국시) → '10/18(일) 13:15'. */
export function sessionLabel(value: string): string {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/)
  if (!match) return value.replace('T', ' ')
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return `${Number(match[2])}/${Number(match[3])}(${'일월화수목금토'[date.getDay()]}) ${match[4]}:${match[5]}`
}

/** '2026-12-24' → '12/24(목)'. */
export function dateLabel(value: string): string {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return value
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return `${Number(match[2])}/${Number(match[3])}(${WEEKDAYS[date.getDay()]})`
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
