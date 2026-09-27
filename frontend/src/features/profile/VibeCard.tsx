import { useId } from 'react'
import { ChevronLeftIcon } from '../../AppShell/icons'
import { cardClass } from '../my/ui'
import { formatVibeDelta, VIBE_BASELINE, VIBE_DELTAS, VIBE_TIERS, vibeTier } from './vibeTier'

const deltaTone = (delta: number) => delta < 0 ? 'bg-red-50 text-red-800' : delta > 0 ? 'bg-green-soft text-green-deep' : 'bg-soft text-ink-secondary'

/**
 * Encore Vibe 점수·객석 반응 등급·오르내리는 규칙을 한 장에 보여 준다.
 * 공개 프로필과 리뷰 화면(공개 리뷰·MY 받은 리뷰·리뷰 작성 완료)이 같이 쓴다.
 *
 * 막대는 `<meter>` 대신 div로 그린다 — 브라우저 기본 막대가 로딩 바처럼 보였고 50이 시작점이라는
 * 표시를 얹을 수 없었다. 스크린리더에는 `role="meter"`와 값으로 같은 뜻을 준다.
 */
export default function VibeCard({ score }: { score: number }) {
  const titleId = useId()
  const tier = vibeTier(score)
  const percent = Math.max(0, Math.min(100, score))
  return <section className={`${cardClass} grid gap-3`} aria-labelledby={titleId}>
    <div className="flex items-center justify-between gap-2">
      <h2 id={titleId} className="text-base font-extrabold">Encore Vibe</h2>
      <span className="shrink-0 rounded-pill bg-green-soft px-2.5 py-0.5 text-xs font-bold text-green-deep">{tier.name}</span>
    </div>
    <p className="text-[32px] font-extrabold leading-none">{score}<span className="ml-1 text-sm font-medium text-muted">/ 100</span></p>
    <div>
      <div role="meter" aria-label="Encore Vibe" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score} aria-valuetext={`${score}점, ${tier.name}`} className="relative h-2.5 w-full overflow-hidden rounded-pill bg-line">
        <div className="h-full rounded-pill bg-green" style={{ width: `${percent}%` }} />
        <div aria-hidden="true" className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-ink/40" style={{ left: `${VIBE_BASELINE}%` }} />
      </div>
      <div aria-hidden="true" className="relative mt-1 h-4 text-[11.5px] text-muted">
        <span className="absolute left-0">0</span>
        <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${VIBE_BASELINE}%` }}>시작 {VIBE_BASELINE}</span>
        <span className="absolute right-0">100</span>
      </div>
    </div>
    <p className="text-sm text-ink-secondary">모든 판매자는 {VIBE_BASELINE}에서 시작해요. 좋은 리뷰를 받으면 오르고, 아쉬운 리뷰를 받으면 내려가요.</p>
    <ul aria-label="리뷰 별점별 점수 변화" className="grid grid-cols-5 gap-1.5">
      {VIBE_DELTAS.map(({ stars, delta }) => <li key={stars} aria-label={`별점 ${stars}점 ${formatVibeDelta(delta)}`} className={`grid justify-items-center rounded-md py-1.5 ${deltaTone(delta)}`}>
        <span className="text-[11.5px]">★{stars}</span><span className="text-sm font-bold">{formatVibeDelta(delta)}</span>
      </li>)}
    </ul>
    <details className="group text-sm">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-bold">등급 구간 보기<ChevronLeftIcon className="size-4 -rotate-90 text-ink-secondary group-open:rotate-90" /></summary>
      <ol className="grid gap-1">
        {VIBE_TIERS.map(item => {
          const current = item.name === tier.name
          return <li key={item.name} aria-current={current ? 'true' : undefined} className={`flex justify-between rounded-md px-3 py-1.5 ${current ? 'bg-green-soft font-bold text-green-deep' : 'text-ink-secondary'}`}>
            <span>{item.name}{current && <span className="sr-only"> (현재 등급)</span>}</span><span>{item.min}~{item.max}</span>
          </li>
        })}
      </ol>
    </details>
  </section>
}
