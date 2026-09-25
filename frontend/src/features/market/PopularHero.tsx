import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { won } from '../../data/mockData'
import styles from './PopularHero.module.css'
import PosterImage from '../common/PosterImage'

export type PopularHeroItem = {
  id: string | number
  title: string
  venueName: string
  posterUrl: string | null
  periodLabel?: string
  listingCount?: number
  lowestUnitPrice?: number
  /**
   * `D-2` 같은 임박 표시. 계산은 호출부가 한다 — 여기서 시각을 읽으면 렌더가 불순해진다.
   * 초마다 바뀌는 카운트다운은 스스로 다시 그리는 노드(`CountdownLabel`)로 넘긴다.
   */
  ddayLabel?: ReactNode
}

function Poster({ item, load, priority, onSettled }: { item: PopularHeroItem; load: boolean; priority: boolean; onSettled: () => void }) {
  const [failed, setFailed] = useState(false)
  if (!item.posterUrl || failed) return <div className="grid aspect-[3/4] w-full shrink-0 place-items-center overflow-hidden bg-soft" role="img" aria-label={`${item.title} 포스터 준비 중`}><span aria-hidden="true" className="text-5xl font-black leading-none text-ink opacity-5">K</span></div>
  if (!load) return <div aria-hidden="true" className="aspect-[3/4] w-full shrink-0 overflow-hidden bg-soft" />
  return <div className="aspect-[3/4] w-full shrink-0 overflow-hidden bg-soft"><PosterImage src={item.posterUrl} alt={`${item.title} 포스터`} width={320} height={480} sizes="(max-width: 640px) 78vw, (max-width: 1100px) 38vw, 320px" loading={priority ? 'eager' : 'lazy'} decoding="async" fetchPriority={priority ? 'high' : 'auto'} draggable={false} onLoad={onSettled} onError={() => { setFailed(true); onSettled() }} className="size-full select-none object-cover" /></div>
}

function TicketTear() {
  return (
    <div aria-hidden="true" className="relative h-px w-full shrink-0 border-t border-dashed border-line">
      <span className="absolute left-0 top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-page" />
      <span className="absolute right-0 top-1/2 size-4 -translate-y-1/2 translate-x-1/2 rounded-full bg-page" />
    </div>
  )
}

/**
 * `moreTo`는 머리글 오른쪽의 `전체보기` 목적지다. **스타일을 새로 정하지 않고 `HomeShelf`가 쓰는
 * 것과 같은 클래스를 쓴다** — 홈 구획의 `전체보기`는 앱에서 한 가지로 보여야 한다.
 *
 * 이 단어는 이 앱에서 **화면 이동 하나만** 뜻한다. 보기 전환에는 쓰지 않는다(`/lastcall`의
 * 토글이 `달력 보기`/`목록 보기`인 이유).
 */
export default function PopularHero({ items, description, heading = '많이 본 공연', eyebrow, itemLabel = '인기 공연', moreTo, emptyText = `지금 표시할 ${heading}이 없어요` }: { items: PopularHeroItem[]; description?: string; heading?: string; eyebrow?: string; itemLabel?: string; moreTo?: string; emptyText?: string }) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const slideRefs = useRef<(HTMLLIElement | null)[]>([])
  const positionRef = useRef(items.length > 1 ? items.length : 0)
  const selectedRef = useRef(0)
  const animationFrame = useRef<number | null>(null)
  const settleTimer = useRef<number | null>(null)
  const drag = useRef({ pointerId: -1, startX: 0, startScrollLeft: 0, moved: false })
  const suppressClick = useRef(false)
  const [selected, setSelected] = useState(0)
  const [activePosition, setActivePosition] = useState(positionRef.current)
  const [settledPosters, setSettledPosters] = useState<Set<number>>(() => new Set())
  const [dragging, setDragging] = useState(false)
  const carouselItems = items.length > 1 ? [...items, ...items, ...items] : items
  const activePosterSettled = !carouselItems[activePosition]?.posterUrl || settledPosters.has(activePosition)

  const markPosterSettled = (position: number) => {
    setSettledPosters((current) => {
      if (current.has(position)) return current
      const next = new Set(current)
      next.add(position)
      return next
    })
  }

  const scrollToPosition = (position: number, behavior: ScrollBehavior = 'smooth') => {
    const viewport = viewportRef.current
    if (!viewport || items.length === 0) return
    const nextPosition = Math.max(0, Math.min(position, carouselItems.length - 1))
    const next = nextPosition % items.length
    const slide = slideRefs.current[nextPosition]
    if (!slide) return
    positionRef.current = nextPosition
    selectedRef.current = next
    setActivePosition(nextPosition)
    setSelected(next)
    const left = slide.offsetLeft - (viewport.clientWidth - slide.clientWidth) / 2
    if (typeof viewport.scrollTo === 'function') {
      viewport.scrollTo({
        left,
        behavior: typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : behavior,
      })
    } else {
      viewport.scrollLeft = left
    }
  }

  const scrollTo = (index: number) => {
    if (items.length === 0) return
    const normalized = (index + items.length) % items.length
    const candidates = [normalized, normalized + items.length, normalized + items.length * 2]
    const nearest = candidates.reduce((best, candidate) => (
      Math.abs(candidate - positionRef.current) < Math.abs(best - positionRef.current) ? candidate : best
    ))
    scrollToPosition(nearest)
  }

  const syncToScroll = () => {
    if (animationFrame.current !== null) window.cancelAnimationFrame(animationFrame.current)
    animationFrame.current = window.requestAnimationFrame(() => {
      const viewport = viewportRef.current
      if (!viewport) return
      const center = viewport.scrollLeft + viewport.clientWidth / 2
      let nearest = positionRef.current
      let distance = Number.POSITIVE_INFINITY
      slideRefs.current.forEach((slide, index) => {
        if (!slide) return
        const nextDistance = Math.abs(slide.offsetLeft + slide.clientWidth / 2 - center)
        if (nextDistance < distance) {
          distance = nextDistance
          nearest = index
        }
      })
      if (nearest !== positionRef.current) {
        positionRef.current = nearest
        selectedRef.current = nearest % items.length
        setActivePosition(nearest)
        setSelected(nearest % items.length)
      }
      if (settleTimer.current !== null) window.clearTimeout(settleTimer.current)
      settleTimer.current = window.setTimeout(() => {
        const current = positionRef.current
        if (items.length > 1 && (current < items.length || current >= items.length * 2)) {
          scrollToPosition(items.length + (current % items.length), 'auto')
        }
      }, 140)
    })
  }

  const nearestSlide = () => {
    const viewport = viewportRef.current
    if (!viewport) return selectedRef.current
    const center = viewport.scrollLeft + viewport.clientWidth / 2
    let nearest = positionRef.current
    let distance = Number.POSITIVE_INFINITY
    slideRefs.current.forEach((slide, index) => {
      if (!slide) return
      const nextDistance = Math.abs(slide.offsetLeft + slide.clientWidth / 2 - center)
      if (nextDistance < distance) {
        distance = nextDistance
        nearest = index
      }
    })
    return nearest
  }

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return
    const viewport = viewportRef.current
    if (!viewport) return
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startScrollLeft: viewport.scrollLeft, moved: false }
    setDragging(true)
  }

  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current
    if (!viewport || drag.current.pointerId !== event.pointerId) return
    const delta = event.clientX - drag.current.startX
    if (Math.abs(delta) > 4 && !drag.current.moved) {
      drag.current.moved = true
      // 누르기만 한 포인터를 바로 점유하면 뒤이어 발생하는 click의 대상이 링크가 아니라
      // 캐러셀 컨테이너가 된다. 실제 드래그로 판정된 뒤에만 점유해야 포스터 클릭과
      // 마우스 드래그가 함께 동작한다.
      if (typeof viewport.setPointerCapture === 'function') viewport.setPointerCapture(event.pointerId)
    }
    if (!drag.current.moved) return
    event.preventDefault()
    viewport.scrollLeft = drag.current.startScrollLeft - delta
  }

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current
    if (!viewport || drag.current.pointerId !== event.pointerId) return
    if (typeof viewport.hasPointerCapture === 'function' && viewport.hasPointerCapture(event.pointerId)) {
      viewport.releasePointerCapture(event.pointerId)
    }
    const moved = drag.current.moved
    drag.current.pointerId = -1
    setDragging(false)
    if (!moved) return
    suppressClick.current = true
    scrollTo(nearestSlide())
    window.setTimeout(() => { suppressClick.current = false }, 0)
  }

  useEffect(() => {
    const initialFrame = window.requestAnimationFrame(() => scrollToPosition(positionRef.current, 'auto'))
    return () => {
      window.cancelAnimationFrame(initialFrame)
      if (animationFrame.current !== null) window.cancelAnimationFrame(animationFrame.current)
      if (settleTimer.current !== null) window.clearTimeout(settleTimer.current)
    }
  // 초기 위치는 마운트 시 한 번만 가운데 복제 세트로 옮긴다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (items.length === 0) return (
    <section aria-labelledby="popular-heading" className="flex flex-col justify-center rounded-lg bg-green-soft px-5 py-8 text-ink sm:px-8">
      {eyebrow && <p className="inline-flex rounded-sm border border-orange bg-orange-soft px-2 py-1 text-xs font-extrabold text-ink">{eyebrow}</p>}
      <h2 id="popular-heading" className="text-2xl font-black">{emptyText}</h2>
      <Link to="/search" className="mt-5 inline-flex min-h-11 items-center rounded-md bg-ink px-4 text-sm font-extrabold text-surface">공연 둘러보기</Link>
    </section>
  )

  return (
    <section aria-labelledby="popular-heading" className="isolate text-ink">
      <div className="flex w-full flex-col">
      <div className="relative z-30 flex shrink-0 items-center justify-between gap-3">
        <div>{eyebrow && <span className="text-xs font-bold text-brand-green">{eyebrow}</span>}<h2 id="popular-heading" className="text-[26px] font-extrabold leading-tight tracking-[-0.05em] [text-wrap:balance]">{heading}</h2>{description && <p className="mt-1 text-xs text-ink-secondary">{description}</p>}</div>
        <div className="relative z-30 flex shrink-0 items-center gap-3">
        {moreTo && <Link to={moreTo} className="-mr-2 inline-flex min-h-11 shrink-0 items-center px-2 text-sm font-semibold text-ink-secondary">전체보기</Link>}
        {items.length > 1 && <div className="hidden gap-2 md:flex"><button type="button" onClick={() => scrollToPosition(positionRef.current - 1)} aria-label={`이전 ${itemLabel}`} className="pointer-events-auto grid size-11 touch-manipulation place-items-center rounded-full border border-line bg-surface text-xl text-ink hover:border-green">‹</button><button type="button" onClick={() => scrollToPosition(positionRef.current + 1)} aria-label={`다음 ${itemLabel}`} className="pointer-events-auto grid size-11 touch-manipulation place-items-center rounded-full border border-line bg-surface text-xl text-ink hover:border-green">›</button></div>}
        </div>
      </div>
      <div className="relative z-0 flex items-center overflow-hidden">
        <div
          ref={viewportRef}
          onScroll={syncToScroll}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onClickCapture={(event) => {
            if (!suppressClick.current) return
            event.preventDefault()
            event.stopPropagation()
          }}
          className={`${styles.carousel} max-h-full w-full ${dragging ? 'cursor-grabbing snap-none' : 'cursor-grab snap-x snap-mandatory'} overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
        >
          {/* touch-action을 건드리지 않는다. 터치 가로 넘김은 위 컨테이너의 네이티브
              스크롤이 담당한다(아래 드래그 핸들러는 `pointerType === 'mouse'`만 받는다).
              `touch-pan-y`를 걸면 브라우저가 가로 제스처를 스크롤러에 넘기지 않아
              휴대폰에서 배너가 손가락으로 안 넘어간다. 세로 스와이프는 기본값에서도
              방향 잠금으로 페이지가 가져간다 — `SwipeActionRow`와 달리 이쪽은 가로를
              JS가 그리지 않는다. */}
          <ol className={`${styles.track} flex items-start py-3`}>
          {carouselItems.map((item, position) => {
            const index = position % items.length
            const accessible = items.length === 1 || (position >= items.length && position < items.length * 2)
            // 무한 순환을 위해 데이터는 세 벌이지만 이미지까지 15장을 한꺼번에 디코딩할
            // 필요는 없다. 선택 카드와 좌우 두 장씩 준비해 PC 양 끝 포스터도 표시한다.
            // 가운데 이미지만 높은 우선순위로 받아 첫 화면의 LCP 요청을 다른 포스터가
            // 가로막지 않게 한다.
            const distanceFromActive = Math.abs(position - activePosition)
            // 첫 요청은 가운데 한 장뿐이다. 그 이미지가 로드·실패로 정리된 뒤에야 양옆을
            // 요청해 10MB가 넘는 옆 포스터가 LCP 이미지의 대역폭을 빼앗지 않게 한다.
            const shouldLoadPoster = items.length === 1 || activePosition === position || (activePosterSettled && distanceFromActive <= 2)
            return <li key={`${position}-${item.id}`} ref={(node) => { slideRefs.current[position] = node }} aria-hidden={accessible ? undefined : true} className={styles.slide}>
            <Link
              to={`/performances/${item.id}`}
              tabIndex={accessible ? undefined : -1}
              draggable={false}
              onDragStart={(event) => event.preventDefault()}
              onClick={(event) => {
                // 가운데 선택 카드만 상세로 이동한다. 양옆 카드는 첫 클릭으로 선택하고,
                // 선택된 뒤 다시 클릭했을 때 상세로 들어가도록 캐러셀의 공간 관계를 유지한다.
                if (activePosition === position) return
                event.preventDefault()
                scrollToPosition(position)
              }}
              aria-label={`${index + 1}번째 ${item.title} 상세 보기`}
              className={`group relative flex select-none flex-col overflow-hidden rounded-md border bg-surface transition-[border-color,transform,opacity] duration-300 ease-out motion-reduce:transition-none hover:-translate-y-0.5 focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-deep ${activePosition === position ? 'z-10 scale-[1.035] border-brand-green-line sm:scale-[1.04]' : 'z-0 scale-[0.92] border-line opacity-60 sm:scale-[0.88]'}`}
            >
              <div className="relative">
                <Poster item={item} load={shouldLoadPoster} priority={activePosition === position} onSettled={() => markPosterSettled(position)} />
                {item.ddayLabel && <span className="absolute left-2 top-2 rounded-sm bg-orange px-2 py-1 text-xs font-extrabold text-white shadow-sm">{item.ddayLabel}</span>}
              </div>
              <TicketTear />
              <div className="flex min-w-0 flex-col p-2.5 sm:p-4">
                {/* 제목은 두 줄을 미리 잡고 공연장은 한 줄로 자른다. 줄 수가 달라지면 카드 높이가
                    제각각이 되어 캐러셀 아랫단이 들쭉날쭉해지고 아래 점 표시까지 밀린다. */}
                <h3 className="line-clamp-2 min-h-[2.75em] break-keep text-sm font-bold leading-snug sm:text-base">{item.title}</h3>
                {item.periodLabel && <p className="mt-2 text-xs font-medium text-ink-secondary">{item.periodLabel}</p>}
                <p className="mt-1 line-clamp-1 text-xs text-ink-secondary">{item.venueName}</p>
                <div className="mt-2 sm:mt-3">
                  {item.lowestUnitPrice !== undefined && <p className="text-base font-bold tabular-nums sm:text-lg">{won(item.lowestUnitPrice)}<span className="ml-1 text-xs font-normal text-ink-secondary">부터</span></p>}
                  {item.listingCount !== undefined && <p className="mt-1 text-xs text-ink-secondary">매물 {item.listingCount}건</p>}
                </div>
              </div>
            </Link>
          </li>})}
          </ol>
        </div>
      </div>
      {/* 점 표시는 탭 영역이 44px이라 레이아웃 상자가 바 높이보다 26px 크다. 그대로 두면
          이 구획만 아래 여백이 다른 구획의 세 배가 된다 — 탭 영역은 두고 상자만 당긴다. */}
      <div className="-my-2 flex shrink-0 items-center justify-center" aria-label={`${items.length}개 중 ${selected + 1}번째 공연`}>
        {items.map((item, index) => <button key={item.id} type="button" aria-label={`${index + 1}번째 ${itemLabel} 보기`} aria-current={selected === index ? 'true' : undefined} onClick={() => scrollTo(index)} className={`min-h-11 rounded-full px-2 transition-opacity motion-reduce:transition-none ${selected === index ? 'opacity-100' : 'opacity-55'}`}><span className={`block h-1.5 rounded-full transition-[width,background-color] motion-reduce:transition-none ${selected === index ? 'w-7 bg-brand-green' : 'w-2 bg-ink-secondary'}`} /></button>)}
      </div>
      </div>
    </section>
  )
}
