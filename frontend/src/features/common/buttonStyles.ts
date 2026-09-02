export type ButtonVariant = 'primary' | 'accent' | 'secondary'
export function buttonClass(variant: ButtonVariant = 'primary') {
  const tones = {
    primary: 'border-ink bg-ink text-white hover:bg-ink-secondary',
    accent: 'border-green-deep bg-green-deep text-white hover:bg-[#06643f]',
    secondary: 'border-line bg-surface text-ink hover:bg-soft',
  }
  return `inline-flex min-h-11 items-center justify-center gap-2 rounded-md border px-4 py-2 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${tones[variant]}`
}
