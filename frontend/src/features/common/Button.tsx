import type { ButtonHTMLAttributes } from 'react'

import { buttonClass, type ButtonVariant } from './buttonStyles'

export default function Button({ variant = 'primary', busy = false, disabled, children, className = '', type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; busy?: boolean }) {
  return <button {...props} type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={`${buttonClass(variant)} ${className}`}>{children}</button>
}
