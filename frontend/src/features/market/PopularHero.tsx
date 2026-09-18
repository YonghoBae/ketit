import useEmblaCarousel from 'embla-carousel-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { won } from '../../data/mockData'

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
  if (!item.posterUrl || failed) return <div className="absolute inset-0 bg-[radial-gradient(circle_at_75%_20%,rgba(54,211,153,0.28),transparent_35%),linear-gradient(135deg,#252b27,#090b0a)]" aria-hidden="true"><span className="absolute right-5 top-4 text-[5rem] font-black leading-none text-white/5 sm:text-[8rem]">K</span></div>
  return <img src={item.posterUrl} alt="" onError={() => setFailed(true)} className="absolute inset-0 size-full object-cover" />
}

export default function PopularHero({ items, description }: { items: PopularHeroItem[]; description: string }) {
  const [viewportRef, embla] = useEmblaCarousel({ loop: items.length > 1 })
  const [selected, setSelected] = useState(0)
  const sync = useCallback(() => { if (embla) setSelected(embla.selectedScrollSnap()) }, [embla])

  useEffect(() => {
    if (!embla) return
    sync()
    embla.on('select', sync).on('reInit', sync)
    return () => { embla.off('select', sync).off('reInit', sync) }
  }, [embla, sync])

  if (items.length === 0) return (
    <section aria-labelledby="popular-heading" className="relative isolate overflow-hidden rounded-lg bg-ink px-5 py-9 text-white sm:px-8">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_85%_15%,rgba(54,211,153,0.22),transparent_38%)]" />
      <p className="text-xs font-extrabold tracking-[0.18em] text-green">KETIT CHART</p>
      <h2 id="popular-heading" className="mt-2 text-2xl font-black">아직 많이 본 공연이 없어요</h2>
      <p className="mt-2 text-sm text-white/65">첫 번째 인기 공연을 기다리고 있어요.</p>
      <Link to="/search" className="mt-6 inline-flex min-h-11 items-center rounded-md bg-white px-4 text-sm font-extrabold text-ink">공연 둘러보기</Link>
    </section>
  )

  return (
    <section aria-labelledby="popular-heading" className="relative overflow-hidden rounded-lg bg-ink text-white">
      <h2 id="popular-heading" className="sr-only">많이 본 공연</h2>
      <div ref={viewportRef} className="overflow-hidden">
        <ol className="flex touch-pan-y">
          {items.map((item, index) => <li key={item.id} className="min-w-0 flex-[0_0_100%]">
            <Link to={`/performances/${item.id}`} aria-label={`${index + 1}위 ${item.title} 상세 보기`} className="group relative isolate grid min-h-[390px] content-end overflow-hidden p-5 focus-visible:outline-offset-[-3px] sm:min-h-[440px] sm:p-8 md:min-h-[470px]">
              <Poster item={item} />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/5" aria-hidden="true" />
              <div className="relative z-10 max-w-2xl">
                <div className="flex items-center gap-2 text-xs font-extrabold tracking-[0.14em] text-green"><span className="grid size-8 place-items-center rounded-full bg-green text-base text-ink">{index + 1}</span>MOST VIEWED</div>
                <h3 className="mt-3 break-keep text-[clamp(1.65rem,7vw,3.25rem)] font-black leading-[1.08] tracking-[-0.035em]">{item.title}</h3>
                <p className="mt-3 line-clamp-2 text-sm font-semibold text-white/80 sm:text-base">{[item.periodLabel, item.venueName].filter(Boolean).join(' · ')}</p>
                <div className="mt-5 flex min-h-6 flex-wrap items-center gap-x-4 gap-y-1 text-sm font-bold">
                  {item.lowestUnitPrice !== undefined && <span>{won(item.lowestUnitPrice)}부터</span>}
                  {item.listingCount !== undefined && <span className="text-white/65">매물 {item.listingCount}건</span>}
                  <span className="ml-auto text-green group-hover:underline">상세 보기</span>
                </div>
              </div>
            </Link>
          </li>)}
        </ol>
      </div>
      <div className="absolute left-5 top-5 z-10 sm:left-8 sm:top-7"><p className="text-xs font-black tracking-[0.18em] text-white">KETIT CHART</p><p className="mt-1 text-xs text-white/65">{description}</p></div>
      {items.length > 1 && <div className="absolute right-5 top-5 z-10 flex items-center gap-2 sm:right-8 sm:top-7"><button type="button" onClick={() => embla?.scrollPrev()} aria-label="이전 인기 공연" className="grid size-9 place-items-center rounded-full border border-white/30 bg-black/20 text-lg backdrop-blur-sm">‹</button><button type="button" onClick={() => embla?.scrollNext()} aria-label="다음 인기 공연" className="grid size-9 place-items-center rounded-full border border-white/30 bg-black/20 text-lg backdrop-blur-sm">›</button></div>}
      <div className="absolute bottom-[7.25rem] left-5 z-10 flex items-center gap-1.5 sm:bottom-[8rem] sm:left-8" aria-label={`${items.length}개 중 ${selected + 1}번째 공연`}>
        {items.map((item, index) => <button key={item.id} type="button" aria-label={`${index + 1}번째 인기 공연 보기`} aria-current={selected === index ? 'true' : undefined} onClick={() => embla?.scrollTo(index)} className={`h-1.5 rounded-full transition-[width,background-color] motion-reduce:transition-none ${selected === index ? 'w-7 bg-green' : 'w-2 bg-white/45'}`} />)}
      </div>
    </section>
  )
}
