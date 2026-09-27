import { useState } from 'react'

const STAR_PATH = 'M12 2.5l2.94 6.1 6.56.82-4.83 4.57 1.24 6.51L12 17.27 6.09 20.5l1.24-6.51L2.5 9.42l6.56-.82z'
const STARS = [1, 2, 3, 4, 5]

function Star({ className }: { className: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 ${className}`}><path d={STAR_PATH} fill="currentColor" /></svg>
}

/**
 * 평점을 별 다섯 개로 그린다. 평균(4.3)은 마지막 별을 비율만큼만 칠한다 —
 * 회색 별 위에 노란 별 줄을 겹치고 폭을 `score / 5`로 자른다. `w-max`가 없으면 grid 카드 안에서
 * 바깥 폭이 카드만큼 늘어나 80%가 별 다섯 개를 다 덮는다(실데이터 4점 리뷰가 5개로 보였다).
 */
export function StarRating({ score, size = 'h-4 w-4' }: { score: number; size?: string }) {
  const percent = Math.max(0, Math.min(5, score)) / 5 * 100
  return <span role="img" aria-label={`5점 만점에 ${Math.round(score * 10) / 10}점`} className="relative inline-flex w-max shrink-0 justify-self-start align-middle">
    <span className="flex text-line">{STARS.map(n => <Star key={n} className={size} />)}</span>
    <span className="absolute inset-y-0 left-0 flex overflow-hidden text-amber-400" style={{ width: `${percent}%` }}>{STARS.map(n => <Star key={n} className={size} />)}</span>
  </span>
}

/** 별을 누르면 그 별까지 칠해진다. 라디오 그룹이라 키보드 방향키로도 고른다. */
export function StarInput({ value, onChange, name }: { value: number; onChange: (value: number) => void; name: string }) {
  const [hover, setHover] = useState(0)
  const shown = hover || value
  return <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
    {STARS.map(n => <label key={n} className="cursor-pointer rounded-md p-1 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-green-deep" onMouseEnter={() => setHover(n)}>
      <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} className="sr-only" />
      <span className="sr-only">{n}점</span>
      <Star className={`h-10 w-10 transition-colors ${n <= shown ? 'text-amber-400' : 'text-line'}`} />
    </label>)}
  </div>
}
