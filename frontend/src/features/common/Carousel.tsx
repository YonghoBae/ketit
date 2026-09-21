import useEmblaCarousel from 'embla-carousel-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { ChevronLeftIcon } from '../../AppShell/icons'

/**
 * 가로로 넘겨 보는 카드 묶음. 동작은 **Embla Carousel**(MIT)이 준다 — 관성 드래그, 스냅,
 * 끝 감지, 컨테이너 밖으로 넘치지 않는 정렬이 전부 거기 있다.
 *
 * <p>직접 짤 때는 `overflow-x-auto snap-x`만 걸어 뒀는데, 마우스로는 끌 수 없고 화살표도
 * 없고 지금 몇 번째인지도 알 수 없었다. 데스크톱에서는 트랙패드가 아니면 넘길 방법이
 * 사실상 없다.
 *
 * <p>화살표는 `md` 이상에서만 보인다. 손가락으로는 끌면 되고, 작은 화면에서 화살표는
 * 카드 위를 덮는다. 끝에 닿으면 비활성이 되어 더 넘길 것이 없다는 것을 알려준다.
 *
 * <p>선택 컨트롤(회차 칩·탭 줄)에는 쓰지 않는다. 드래그가 탭을 삼켜 고르기가 어려워진다 —
 * 그쪽은 평범한 가로 스크롤이 맞다.
 */
export default function Carousel({ label, children }: { label: string; children: ReactNode }) {
  const [ref, embla] = useEmblaCarousel({ align: 'start', containScroll: 'trimSnaps' })
  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(false)

  const sync = useCallback(() => {
    if (!embla) return
    setCanPrev(embla.canScrollPrev())
    setCanNext(embla.canScrollNext())
  }, [embla])

  useEffect(() => {
    if (!embla) return
    // 이 효과가 하는 일이 곧 "외부 시스템과 상태를 맞추는 것"이다. 끝에 닿았는지는 Embla가
    // 명령형으로만 알려주므로 렌더 중에 알 방법이 없다.
    // eslint-disable-next-line react/set-state-in-effect
    sync()
    embla.on('select', sync).on('reInit', sync)
    return () => { embla.off('select', sync).off('reInit', sync) }
  }, [embla, sync])

  return (
    <div className="relative min-w-0">
      <div className="overflow-hidden" ref={ref}>
        <ul className="flex gap-2 px-3 py-3" aria-label={label}>{children}</ul>
      </div>
      {[
        // '매물'로 고정하지 않는다 — 셋 중 둘(PopularShelfSection·GenreRankingShelf)은 공연
        // 카드를 담고, 매물 카드를 담는 곳은 검색 하나뿐이다(S15P21B105-200 최종 리뷰 M7).
        { dir: 'prev' as const, label: '이전 카드', on: canPrev, css: 'left-1', turn: '' },
        { dir: 'next' as const, label: '다음 카드', on: canNext, css: 'right-1', turn: 'rotate-180' },
      ].map((arrow) => (
        <button
          key={arrow.dir}
          type="button"
          aria-label={arrow.label}
          disabled={!arrow.on}
          onClick={() => arrow.dir === 'prev' ? embla?.scrollPrev() : embla?.scrollNext()}
          className={`absolute top-1/2 hidden size-9 -translate-y-1/2 place-items-center rounded-pill border border-line bg-surface shadow-sm transition-opacity duration-200 ease-out disabled:opacity-0 md:grid ${arrow.css}`}
        >
          <span className={arrow.turn}><ChevronLeftIcon /></span>
        </button>
      ))}
    </div>
  )
}
