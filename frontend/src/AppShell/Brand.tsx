import { Link } from 'react-router'

type BrandProps = {
  variant?: 'compact' | 'full'
  size?: 'small' | 'medium' | 'large'
}

const sizes = {
  small: 'text-xl',
  medium: 'text-2xl',
  large: 'text-4xl',
}

export default function Brand({ variant = 'compact', size = 'medium' }: BrandProps) {
  return (
    <Link to="/" aria-label="KETIT" className="inline-flex shrink-0 flex-col items-start text-ink">
      <span className={`${sizes[size]} font-black leading-none tracking-[-0.055em]`}>
        KET<span className="text-brand-green">IT</span>
      </span>
      {variant === 'full' && (
        <span aria-hidden="true" className="mt-1 text-xs font-semibold tracking-[0.22em] text-ink">
          K-Ticket + IT
        </span>
      )}
    </Link>
  )
}
