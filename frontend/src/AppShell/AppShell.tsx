import { Outlet } from 'react-router'
import DesktopHeader from './DesktopHeader'
import MobileBottomNav from './MobileBottomNav'
import MobileHeader from './MobileHeader'

export default function AppShell() {
  return (
    <div className="min-h-screen bg-page">
      <DesktopHeader />
      <MobileHeader />
      <main className="mx-auto max-w-[1200px] px-4 pb-24 pt-4 md:px-6 md:pb-12 md:pt-8">
        <Outlet />
      </main>
      <MobileBottomNav />
    </div>
  )
}
