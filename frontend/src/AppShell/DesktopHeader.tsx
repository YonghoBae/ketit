import { NavLink } from 'react-router'

const links = [
  { to: '/', label: '마켓' },
  { to: '/agents', label: '예약구매' },
]

export default function DesktopHeader() {
  return (
    <header className="hidden border-b border-line bg-surface md:block">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-8 px-6">
        <NavLink to="/" className="text-xl font-bold tracking-tight text-ink">
          GETIT
        </NavLink>
        <nav className="flex items-center gap-6">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === '/'}
              className={({ isActive }) =>
                `text-sm font-semibold ${isActive ? 'text-green-deep' : 'text-ink-secondary'}`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <p className="ml-auto text-xs text-ink-secondary">모든 매물이 정가 이하 · 수수료 포함</p>
      </div>
    </header>
  )
}
