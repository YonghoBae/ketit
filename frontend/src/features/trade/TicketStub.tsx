import type { ReactNode } from 'react'

/**
 * 결제가 끝난 주문의 큰 티켓 카드. 목록의 매물 카드는 `market/TicketTear`가
 * 같은 형태를 만든다 — 이쪽은 절취선이 가로이고 stub이 텍스트라는 점만 다르다.
 *
 * 목록 카드와 달리 여기는 화면에 하나뿐이라 노치를 카드 폭 전체에 걸친다.
 *
 * 노치는 마스크가 아니라 페이지색 원을 얹어 판다. 마스크를 쓰면 그림자가
 * 마스크를 따라오지 않아 모서리가 새는데, 이 카드는 그림자가 없고 배경이
 * 항상 `--color-page` 단색이라 이 방법이 더 싸고 정확하다.
 */
export default function TicketStub({
  stub,
  children,
}: {
  /** 절취선 위 — 무엇을 샀는가. 게이트에서 보여줄 부분. */
  stub: ReactNode
  /** 절취선 아래 — 거래 정보와 행동. */
  children: ReactNode
}) {
  return (
    <aside className="relative h-fit rounded-md bg-surface">
      <div className="p-5">{stub}</div>

      {/* 절취선. 좌우 노치가 이 선 위에 중심을 맞춘다. */}
      <div className="relative">
        <span
          aria-hidden="true"
          className="absolute -left-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-page"
        />
        <span
          aria-hidden="true"
          className="absolute -right-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-page"
        />
        <hr className="mx-6 h-px border-0 bg-[repeating-linear-gradient(to_right,var(--color-muted2)_0_3px,transparent_3px_9px)]" />
      </div>

      <div className="flex flex-col gap-4 p-5">{children}</div>
    </aside>
  )
}
