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
  if (!item.posterUrl || failed) return <div className="grid h-[360px] place-items-center bg-soft sm:h-[440px] lg:h-[520px]" role="img" aria-label={`${item.title} 포스터 준비 중`}><span aria-hidden="true" className="text-[6rem] font-black leading-none text-ink opacity-5 sm:text-[8rem]">K</span></div>
  return <div className="grid h-[360px] place-items-center bg-page sm:h-[440px] lg:h-[520px]"><img src={item.posterUrl} alt={`${item.title} 포스터`} onError={() => setFailed(true)} className="size-full object-contain" /></div>
}

export default function PopularHero({ items, description, heading = '많이 본 공연', eyebrow = 'KETIT CHART', rankLabel = 'MOST VIEWED', itemLabel = '인기 공연' }: { items: PopularHeroItem[]; description: string; heading?: string; eyebrow?: string; rankLabel?: string; itemLabel?: string }) {
  const [viewportRef, embla] = useEmblaCarousel({ align: 'center', loop: items.length > 1 })
  const [selected, setSelected] = useState(0)
  const sync = useCallback(() => { if (embla) setSelected(embla.selectedScrollSnap()) }, [embla])

  useEffect(() => {
    if (!embla) return
    sync()
    embla.on('select', sync).on('reInit', sync)
    return () => { embla.off('select', sync).off('reInit', sync) }
  }, [embla, sync])

  if (items.length === 0) return (
    <section aria-labelledby="popular-heading" className="overflow-hidden rounded-lg border border-line bg-surface px-5 py-9 text-ink sm:px-8">
      <p className="inline-flex rounded-sm border border-orange bg-orange-soft px-2 py-1 text-xs font-extrabold text-ink">{eyebrow}</p>
      <h2 id="popular-heading" className="mt-2 text-2xl font-black">지금 표시할 {heading}이 없어요</h2>
      <p className="mt-2 text-sm text-ink-secondary">다른 공연을 먼저 둘러보세요.</p>
      <Link to="/search" className="mt-6 inline-flex min-h-11 items-center rounded-md bg-ink px-4 text-sm font-extrabold text-surface">공연 둘러보기</Link>
    </section>
  )

  return (
    <section aria-labelledby="popular-heading" className="overflow-hidden rounded-lg border border-line bg-surface py-5 text-ink sm:py-7">
      <div className="flex items-start justify-between gap-4 px-5 sm:px-8">
        <div><span className="inline-flex rounded-sm border border-orange bg-orange-soft px-2 py-1 text-xs font-extrabold text-ink">{eyebrow}</span><h2 id="popular-heading" className="mt-2 text-xl font-extrabold">{heading}</h2><p className="mt-1 text-xs text-ink-secondary">{description}</p></div>
        {items.length > 1 && <div className="flex items-center gap-2"><button type="button" onClick={() => embla?.scrollPrev()} aria-label={`이전 ${itemLabel}`} className="grid size-11 place-items-center rounded-full border border-line bg-surface text-xl text-ink transition-colors hover:bg-soft">‹</button><button type="button" onClick={() => embla?.scrollNext()} aria-label={`다음 ${itemLabel}`} className="grid size-11 place-items-center rounded-full border border-line bg-surface text-xl text-ink transition-colors hover:bg-soft">›</button></div>}
      </div>
      <div ref={viewportRef} className="mt-5 overflow-hidden">
        <ol className="flex touch-pan-y items-center">
          {items.map((item, index) => <li key={item.id} className="min-w-0 flex-[0_0_74%] px-1.5 sm:flex-[0_0_50%] sm:px-2.5 lg:flex-[0_0_38%]">
            <Link to={`/performances/${item.id}`} aria-label={`${index + 1}번째 ${item.title} 상세 보기`} className={`group block overflow-hidden rounded-md border bg-surface transition-[opacity,transform,border-color] duration-300 motion-reduce:transition-none ${selected === index ? 'scale-100 border-brand-green-line opacity-100' : 'scale-[0.94] border-line opacity-65 hover:opacity-90'}`}>
              <Poster item={item} />
              <div className="border-t border-line p-4 sm:p-5">
                <div className="flex items-center gap-2 text-xs font-extrabold text-orange-deep"><span className="grid size-8 place-items-center rounded-full bg-orange-soft text-base text-ink">{index + 1}</span>{rankLabel}</div>
                <h3 className="mt-3 line-clamp-2 break-keep text-lg font-black leading-tight tracking-[-0.025em] sm:text-xl">{item.title}</h3>
                <p className="mt-2 line-clamp-2 text-xs font-semibold text-ink-secondary sm:text-sm">{[item.periodLabel, item.venueName].filter(Boolean).join(' · ')}</p>
                <div className="mt-4 flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold sm:text-sm">
                  {item.lowestUnitPrice !== undefined && <span>{won(item.lowestUnitPrice)}부터</span>}
                  {item.listingCount !== undefined && <span className="text-ink-secondary">매물 {item.listingCount}건</span>}
                  <span className="ml-auto text-brand-green group-hover:underline">상세 보기</span>
                </div>
              </div>
            </Link>
          </li>)}
        </ol>
      </div>
      <div className="mt-5 flex items-center justify-center gap-1.5" aria-label={`${items.length}개 중 ${selected + 1}번째 공연`}>
        {items.map((item, index) => <button key={item.id} type="button" aria-label={`${index + 1}번째 ${itemLabel} 보기`} aria-current={selected === index ? 'true' : undefined} onClick={() => embla?.scrollTo(index)} className={`min-h-11 rounded-full px-1 transition-opacity motion-reduce:transition-none ${selected === index ? 'opacity-100' : 'opacity-55'}`}><span className={`block h-1.5 rounded-full transition-[width,background-color] motion-reduce:transition-none ${selected === index ? 'w-7 bg-brand-green' : 'w-2 bg-ink-secondary'}`} /></button>)}
      </div>
    </section>
  )
}
