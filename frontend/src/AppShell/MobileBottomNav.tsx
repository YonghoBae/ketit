import { NavLink } from 'react-router'

const links = [
  { to: '/', label: '마켓' },
  { to: '/agents', label: '예약구매' },
]

export default function MobileBottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-surface md:hidden">
      {links.map((link) => (
        <NavLink
          key={link.to}
          to={link.to}
          end={link.to === '/'}
          className={({ isActive }) =>
            `flex min-h-[56px] flex-1 items-center justify-center text-sm font-semibold ${
              isActive ? 'text-green-deep' : 'text-ink-secondary'
            }`
          }
        >
          {link.label}
        </NavLink>
      ))}
    </nav>
  )
}
