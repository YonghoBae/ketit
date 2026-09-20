import { Link } from 'react-router'
import Brand from './Brand'

export default function Footer({ width = 'max-w-[1200px]' }: { width?: string }) {
  return <footer className={`mx-auto ${width} border-t border-line px-4 py-8 text-sm leading-relaxed text-ink-secondary md:px-6`}>
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><Brand size="small" /><span>· 공연 티켓을 더 쉽고 안전하게 연결합니다.</span></div>
    <nav aria-label="보조 메뉴" className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
      <Link to="/search" className="inline-flex min-h-11 items-center">티켓 검색</Link>
      <Link to="/chat" className="inline-flex min-h-11 items-center">채팅</Link>
      <Link to="/notifications" className="inline-flex min-h-11 items-center">알림</Link>
    </nav>
  </footer>
}
