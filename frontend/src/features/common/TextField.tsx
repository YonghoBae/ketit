import { useId, type InputHTMLAttributes } from 'react'

export default function TextField({ label, hint, error, id, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const description = [props['aria-describedby'], hint && `${inputId}-hint`, error && `${inputId}-error`].filter(Boolean).join(' ') || undefined
  return <div className="grid gap-2">
    <label htmlFor={inputId} className="text-sm font-bold text-ink">{label}</label>
    <input {...props} id={inputId} aria-invalid={error ? true : props['aria-invalid']} aria-describedby={description} className={`min-h-12 w-full min-w-0 rounded-md border bg-surface px-3 text-base text-ink [appearance:textfield] disabled:cursor-not-allowed disabled:bg-soft read-only:bg-soft read-only:text-ink-secondary [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${error ? 'border-red-700' : 'border-line'} ${className}`} />
    {hint && <p id={`${inputId}-hint`} className="text-xs text-ink-secondary">{hint}</p>}
    {error && <p id={`${inputId}-error`} role="alert" className="text-sm text-red-800">{error}</p>}
  </div>
}
