import { NavLink } from 'react-router'

export default function MobileHeader() {
  return (
    <header className="flex h-14 items-center border-b border-line bg-surface px-4 md:hidden">
      <NavLink to="/" className="text-lg font-bold tracking-tight text-ink">
        GETIT
      </NavLink>
    </header>
  )
}
