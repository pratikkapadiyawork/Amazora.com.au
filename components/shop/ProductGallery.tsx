'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { ChevronLeft, ChevronRight, ZoomIn } from 'lucide-react'
import { SmartImage } from '@/components/shared/SmartImage'

// loaded only when a shopper opens a photo
const PhotoViewer = dynamic(() => import('./PhotoViewer').then(m => m.PhotoViewer), { ssr: false })

interface Props {
  images: string[]
  name: string
  badge?: React.ReactNode
}

/**
 * Product photo gallery.
 * Uses the browser's own horizontal scroll with snap points, so swiping on a phone is native
 * (momentum, no JS on the gesture). Arrows, dots, thumbnails and arrow keys all scroll the same strip.
 */
export function ProductGallery({ images, name, badge }: Props) {
  const strip  = useRef<HTMLDivElement>(null)
  const thumbs = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const [viewer, setViewer] = useState<number | null>(null)
  const count = images.length

  const go = useCallback((i: number) => {
    const el = strip.current
    if (!el) return
    const next = Math.max(0, Math.min(count - 1, i))
    el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' })
  }, [count])

  // which photo is showing: read on scroll, at most once per frame
  useEffect(() => {
    const el = strip.current
    if (!el) return
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => setActive(Math.round(el.scrollLeft / (el.clientWidth || 1))))
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => { el.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf) }
  }, [])

  // keep the active thumbnail in view when there are many
  useEffect(() => {
    const t = thumbs.current?.children[active] as HTMLElement | undefined
    const row = thumbs.current
    if (!t || !row) return
    const left = t.offsetLeft - row.clientWidth / 2 + t.clientWidth / 2
    row.scrollTo({ left, behavior: 'smooth' })
  }, [active])

  return (
    <div className="space-y-3">
      <div
        className="relative aspect-square rounded-2xl overflow-hidden bg-white shadow-card"
        role="region"
        aria-roledescription="carousel"
        aria-label={`${name} photos`}
        tabIndex={0}
        onKeyDown={e => {
          if (e.key === 'ArrowRight') { e.preventDefault(); go(active + 1) }
          if (e.key === 'ArrowLeft')  { e.preventDefault(); go(active - 1) }
        }}
      >
        <div
          ref={strip}
          data-gallery-strip
          className="flex h-full w-full overflow-x-auto snap-x snap-mandatory overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ touchAction: 'pan-x pan-y' }}
        >
          {(count ? images : ['']).map((src, i) => (
            <div
              key={i}
              className="relative h-full w-full flex-none snap-center snap-always cursor-zoom-in"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count || 1}`}
              onClick={() => count && setViewer(i)}
            >
              <SmartImage
                src={src}
                alt={i === 0 ? name : `${name}, view ${i + 1}`}
                fill
                className="object-cover select-none pointer-events-none"
                sizes="(max-width: 1024px) 100vw, 50vw"
                priority={i === 0}
                fallbackGradient="from-brand-navy to-brand-steel"
              />
            </div>
          ))}
        </div>

        {badge}

        {count > 0 && (
          <button
            type="button"
            onClick={() => setViewer(active)}
            aria-label="Zoom photo"
            className="absolute right-3 top-3 w-10 h-10 flex items-center justify-center rounded-full bg-black/55 text-[#F3D27A] border border-[#F3D27A]/30 hover:bg-black/75 transition"
          >
            <ZoomIn size={18} />
          </button>
        )}

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(active - 1)}
              disabled={active === 0}
              aria-label="Previous photo"
              className="hidden lg:flex absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 items-center justify-center rounded-full bg-black/55 text-[#F3D27A] border border-[#F3D27A]/30 hover:bg-black/75 transition disabled:opacity-0"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              onClick={() => go(active + 1)}
              disabled={active === count - 1}
              aria-label="Next photo"
              className="hidden lg:flex absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 items-center justify-center rounded-full bg-black/55 text-[#F3D27A] border border-[#F3D27A]/30 hover:bg-black/75 transition disabled:opacity-0"
            >
              <ChevronRight size={20} />
            </button>
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1.5">
              {images.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => go(i)}
                  aria-label={`Show photo ${i + 1}`}
                  aria-current={i === active}
                  className={`h-1.5 rounded-full transition-all ${i === active ? 'w-5 bg-[#F3D27A]' : 'w-1.5 bg-white/55'}`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {count > 1 && (
        <div ref={thumbs} className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {images.map((img, i) => (
            <button
              key={i}
              type="button"
              onClick={() => go(i)}
              aria-label={`Show photo ${i + 1}`}
              className={`relative w-16 h-16 rounded-xl overflow-hidden border-2 transition-all flex-shrink-0 ${
                i === active ? 'border-brand-red' : 'border-transparent opacity-60 hover:opacity-90'
              }`}
            >
              <SmartImage
                src={img}
                alt=""
                fill
                className="object-cover"
                sizes="64px"
                fallbackGradient="from-brand-navy to-brand-steel"
              />
            </button>
          ))}
        </div>
      )}

      {viewer !== null && (
        <PhotoViewer images={images} name={name} start={viewer} onClose={() => setViewer(null)} />
      )}
    </div>
  )
}
