export const chipClass = (on: boolean) =>
  `inline-flex min-h-11 items-center gap-1 rounded-pill border px-4 text-sm font-bold transition-colors disabled:opacity-50 ${on ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink active:bg-soft'}`
