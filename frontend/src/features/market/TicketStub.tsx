import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { HeartButton } from '../my/ui'
import './ticketStub.css'

/**
 * 원본 `.product` — 홈과 검색이 같이 쓰는 티켓 스텁 카드의 껍데기.
 * 천공·노치는 `ticketStub.css`가, 안쪽 정보 조판은 호출자가 그린다.
 *
 * 하트는 링크 안에 넣을 수 없어(중첩 대화형) 카드 위에 겹쳐 둔다.
 * 정보 열이 28px을 비워 두므로 20px 하트 글리프가 글자를 덮지 않는다.
 *
 * 모바일은 가로(포스터 왼쪽), 데스크톱은 세로 4열 — 한 컴포넌트가 둘 다 한다.
 */
export default function TicketStub({
  to,
  poster,
  title,
  wished,
  onToggleWish,
  /** 데스크톱 4열 그리드에 놓이는 카드는 세로로 뒤집힌다 (홈). 검색 목록은 늘 가로다. */
  desktopVertical = false,
  children,
}: {
  to: string
  poster: string
  title: string
  wished: boolean
  onToggleWish: () => void
  desktopVertical?: boolean
  children: ReactNode
}) {
  return (
    <div className="relative">
      <Link
        to={to}
        className={`ticket-stub grid grid-cols-[80px_1fr_22px] items-start gap-3.5 rounded-md border border-line bg-surface p-3.5 transition-transform active:scale-[0.985] ${
          desktopVertical
            ? 'ticket-stub-grid md:flex md:flex-col md:gap-2 md:p-4 md:shadow-sm md:transition-shadow md:hover:shadow-md'
            : ''
        }`}
      >
        <img
          src={poster}
          alt=""
          width={320}
          height={440}
          className={`aspect-[2/3] w-20 shrink-0 self-start rounded-sm object-cover ${
            desktopVertical ? 'md:aspect-[8/11] md:w-full md:self-auto' : ''
          }`}
        />
        {/* md:contents 로 데스크톱에서는 래퍼가 사라져 정보 블록이 카드의 세로 흐름에 그대로 붙는다. */}
        <div className={`flex min-w-0 flex-1 flex-col ${desktopVertical ? 'md:contents' : ''}`}>
          {children}
        </div>
      </Link>
      <span className="absolute top-1 right-0 md:top-2 md:right-1">
        <HeartButton title={title} active={wished} onToggle={onToggleWish} />
      </span>
    </div>
  )
}
