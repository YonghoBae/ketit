import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router'
import { won } from '../../data/mockData'
import styles from './PopularHero.module.css'

export type PopularHeroItem = {
  id: string | number
  title: string
  venueName: string
  posterUrl: string | null
  periodLabel?: string
  listingCount?: number
  lowestUnitPrice?: number
}

function Poster({ item }: { item: PopularHeroItem }) {
  const [failed, setFailed] = useState(false)
  if (!item.posterUrl || failed) return <div className="grid aspect-[2/3] w-full shrink-0 place-items-center overflow-hidden bg-soft" role="img" aria-label={`${item.title} 포스터 준비 중`}><span aria-hidden="true" className="text-5xl font-black leading-none text-ink opacity-5">K</span></div>
  return <div className="aspect-[2/3] w-full shrink-0 overflow-hidden bg-soft"><img src={item.posterUrl} alt={`${item.title} 포스터`} draggable={false} onError={() => setFailed(true)} className="size-full select-none object-contain" /></div>
}

function TicketTear() {
  return (
    <div aria-hidden="true" className="relative h-px w-full shrink-0 border-t border-dashed border-line">
      <span className="absolute left-0 top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-page" />
      <span className="absolute right-0 top-1/2 size-4 -translate-y-1/2 translate-x-1/2 rounded-full bg-page" />
    </div>
  )
}

export default function PopularHero({ items, description, heading = '많이 본 공연', eyebrow = 'KETIT CHART', itemLabel = '인기 공연' }: { items: PopularHeroItem[]; description: string; heading?: string; eyebrow?: string; itemLabel?: string }) {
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
  const [dragging, setDragging] = useState(false)
  const carouselItems = items.length > 1 ? [...items, ...items, ...items] : items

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
    viewport.setPointerCapture(event.pointerId)
    setDragging(true)
  }

  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current
    if (!viewport || drag.current.pointerId !== event.pointerId) return
    const delta = event.clientX - drag.current.startX
    if (Math.abs(delta) > 4) drag.current.moved = true
    if (!drag.current.moved) return
    event.preventDefault()
    viewport.scrollLeft = drag.current.startScrollLeft - delta
  }

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current
    if (!viewport || drag.current.pointerId !== event.pointerId) return
    if (viewport.hasPointerCapture(event.pointerId)) viewport.releasePointerCapture(event.pointerId)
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
    <section aria-labelledby="popular-heading" className="flex h-full snap-start snap-always flex-col justify-center rounded-lg bg-green-soft px-5 py-8 text-ink sm:px-8">
      <p className="inline-flex rounded-sm border border-orange bg-orange-soft px-2 py-1 text-xs font-extrabold text-ink">{eyebrow}</p>
      <h2 id="popular-heading" className="mt-2 text-2xl font-black">지금 표시할 {heading}이 없어요</h2>
      <p className="mt-2 text-sm text-ink-secondary">다른 공연을 먼저 둘러보세요.</p>
      <Link to="/search" className="mt-6 inline-flex min-h-11 items-center rounded-md bg-ink px-4 text-sm font-extrabold text-surface">공연 둘러보기</Link>
    </section>
  )

  return (
    <section aria-labelledby="popular-heading" className="isolate h-full snap-start snap-always overflow-hidden text-ink">
      <div className="mx-auto flex h-full w-full max-w-[1200px] flex-col px-4 pb-20 pt-5 md:px-6 md:pb-5 md:pt-6">
      <div className="relative z-30 flex shrink-0 items-end justify-between gap-4">
        <div><span className="text-xs font-bold text-brand-green">{eyebrow}</span><h2 id="popular-heading" className="mt-1 text-xl font-extrabold">{heading}</h2><p className="mt-1 text-xs text-ink-secondary">{description}</p></div>
        {items.length > 1 && <div className="relative z-30 flex gap-2"><button type="button" onClick={() => scrollToPosition(positionRef.current - 1)} aria-label={`이전 ${itemLabel}`} className="pointer-events-auto grid size-11 touch-manipulation place-items-center rounded-full border border-line bg-surface text-xl text-ink hover:border-green">‹</button><button type="button" onClick={() => scrollToPosition(positionRef.current + 1)} aria-label={`다음 ${itemLabel}`} className="pointer-events-auto grid size-11 touch-manipulation place-items-center rounded-full border border-line bg-surface text-xl text-ink hover:border-green">›</button></div>}
      </div>
      <div className="relative z-0 mt-2 flex min-h-0 flex-1 items-center overflow-hidden sm:mt-3">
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
          <ol className={`${styles.track} flex touch-pan-y items-start py-3 sm:py-4`}>
          {carouselItems.map((item, position) => {
            const index = position % items.length
            const accessible = items.length === 1 || (position >= items.length && position < items.length * 2)
            return <li key={`${position}-${item.id}`} ref={(node) => { slideRefs.current[position] = node }} aria-hidden={accessible ? undefined : true} className={styles.slide}>
            <Link to={`/performances/${item.id}`} tabIndex={accessible ? undefined : -1} draggable={false} onDragStart={(event) => event.preventDefault()} aria-label={`${index + 1}번째 ${item.title} 상세 보기`} className={`group relative flex select-none flex-col overflow-hidden rounded-md border bg-surface transition-[border-color,transform,opacity] duration-300 ease-out motion-reduce:transition-none hover:-translate-y-0.5 focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-deep ${activePosition === position ? 'z-10 scale-[1.035] border-brand-green-line sm:scale-[1.04]' : 'z-0 scale-[0.92] border-line opacity-60 sm:scale-[0.88]'}`}>
              <Poster item={item} />
              <TicketTear />
              <div className="flex min-w-0 flex-col p-2.5 sm:p-4">
                <h3 className="line-clamp-2 break-keep text-sm font-bold leading-snug sm:text-base">{item.title}</h3>
                {item.periodLabel && <p className="mt-2 text-xs font-medium text-ink-secondary">{item.periodLabel}</p>}
                <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">{item.venueName}</p>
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
      <div className="flex shrink-0 items-center justify-center gap-1.5" aria-label={`${items.length}개 중 ${selected + 1}번째 공연`}>
        {items.map((item, index) => <button key={item.id} type="button" aria-label={`${index + 1}번째 ${itemLabel} 보기`} aria-current={selected === index ? 'true' : undefined} onClick={() => scrollTo(index)} className={`min-h-11 rounded-full px-1 transition-opacity motion-reduce:transition-none ${selected === index ? 'opacity-100' : 'opacity-55'}`}><span className={`block h-1.5 rounded-full transition-[width,background-color] motion-reduce:transition-none ${selected === index ? 'w-7 bg-brand-green' : 'w-2 bg-ink-secondary'}`} /></button>)}
      </div>
      </div>
    </section>
  )
}
