'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useBackToClose } from '@/hooks/useBackToClose'

interface Props {
  images: string[]
  name: string
  start: number
  onClose: () => void
}

const MAX_ZOOM = 4
const TAP_ZOOM = 2.5

/** 1920px optimised copy: sharp when zoomed, far lighter than the 4000px originals */
const large = (src: string) =>
  src.startsWith('/') ? `/_next/image?url=${encodeURIComponent(src)}&w=1920&q=75` : src

/**
 * Fullscreen photo viewer with zoom.
 * Phones: swipe between photos, double-tap or pinch to zoom, drag to look around, Back closes.
 * Desktop: click to zoom in/out at the pointer, drag to pan, arrow keys, Esc closes.
 */
export function PhotoViewer({ images, name, start, onClose }: Props) {
  const strip = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(start)
  const [zoomed, setZoomed] = useState(false)
  useBackToClose(true, onClose, 'amzPhoto')

  // open on the photo that was tapped, without animating there
  useEffect(() => {
    const el = strip.current
    if (el) el.scrollLeft = start * el.clientWidth
  }, [start])

  // lock page scroll behind the viewer
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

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

  const go = useCallback((i: number) => {
    const el = strip.current
    if (!el) return
    el.scrollTo({ left: Math.max(0, Math.min(images.length - 1, i)) * el.clientWidth, behavior: 'smooth' })
  }, [images.length])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' && !zoomed) go(active + 1)
      if (e.key === 'ArrowLeft' && !zoomed) go(active - 1)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [active, zoomed, go, onClose])

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${name} photos`}
      className="fixed inset-0 z-[400] bg-black flex flex-col"
    >
      <div className="flex items-center justify-between px-4 pt-[max(12px,env(safe-area-inset-top))] pb-2 text-white/80">
        <span className="text-sm tabular-nums">{active + 1} / {images.length}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close photos"
          autoFocus
          className="w-11 h-11 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
        >
          <X size={22} />
        </button>
      </div>

      <div
        ref={strip}
        className={`flex flex-1 min-h-0 snap-x snap-mandatory overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${zoomed ? 'overflow-hidden' : 'overflow-x-auto'}`}
      >
        {images.map((src, i) => (
          <ZoomSlide
            key={src + i}
            src={large(src)}
            alt={i === 0 ? name : `${name}, view ${i + 1}`}
            active={i === active}
            near={Math.abs(i - active) <= 1}
            onZoomChange={i === active ? setZoomed : undefined}
          />
        ))}
      </div>

      {images.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => go(active - 1)}
            disabled={active === 0 || zoomed}
            aria-label="Previous photo"
            className="hidden lg:flex absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-0"
          >
            <ChevronLeft size={24} />
          </button>
          <button
            type="button"
            onClick={() => go(active + 1)}
            disabled={active === images.length - 1 || zoomed}
            aria-label="Next photo"
            className="hidden lg:flex absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-0"
          >
            <ChevronRight size={24} />
          </button>
        </>
      )}

      <p className="text-center text-xs text-white/45 px-4 pt-2 pb-[max(14px,env(safe-area-inset-bottom))]">
        <span className="lg:hidden">Double-tap or pinch to zoom</span>
        <span className="hidden lg:inline">Click to zoom · drag to look around</span>
      </p>
    </div>,
    document.body,
  )
}

interface View { s: number; x: number; y: number }

function ZoomSlide({ src, alt, active, near, onZoomChange }: {
  src: string
  alt: string
  active: boolean
  near: boolean
  onZoomChange?: (zoomed: boolean) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>({ s: 1, x: 0, y: 0 })
  const viewRef = useRef(view)
  viewRef.current = view
  const pts = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ dist: number; s: number; mx: number; my: number; x: number; y: number } | null>(null)
  const drag = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(null)
  const lastTap = useRef({ t: 0, x: 0, y: 0 })

  const zoomed = view.s > 1.01
  useEffect(() => { onZoomChange?.(zoomed) }, [zoomed, onZoomChange])
  useEffect(() => { if (!active) setView({ s: 1, x: 0, y: 0 }) }, [active])

  /** keep the photo covering the frame: no panning past its edges */
  const clamp = useCallback((v: View): View => {
    const el = box.current
    if (!el || v.s <= 1) return { s: 1, x: 0, y: 0 }
    const mx = (el.clientWidth * (v.s - 1)) / 2
    const my = (el.clientHeight * (v.s - 1)) / 2
    return { s: v.s, x: Math.max(-mx, Math.min(mx, v.x)), y: Math.max(-my, Math.min(my, v.y)) }
  }, [])

  /** zoom to `s` keeping the point under (clientX, clientY) still */
  const zoomTo = useCallback((s: number, cx: number, cy: number, from = viewRef.current) => {
    const el = box.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const px = cx - (r.left + r.width / 2)
    const py = cy - (r.top + r.height / 2)
    const k = s / from.s
    setView(clamp({ s, x: px - (px - from.x) * k, y: py - (py - from.y) * k }))
  }, [clamp])

  const onPointerDown = (e: React.PointerEvent) => {
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()]
      gesture.current = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        s: viewRef.current.s,
        mx: (a.x + b.x) / 2,
        my: (a.y + b.y) / 2,
        x: viewRef.current.x,
        y: viewRef.current.y,
      }
      drag.current = null
    } else if (pts.current.size === 1) {
      drag.current = { px: e.clientX, py: e.clientY, x: viewRef.current.x, y: viewRef.current.y, moved: false }
    }
    if (viewRef.current.s > 1.01 || pts.current.size === 2) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (gesture.current && pts.current.size === 2) {
      const [a, b] = [...pts.current.values()]
      const g = gesture.current
      const s = Math.max(1, Math.min(MAX_ZOOM, (g.s * Math.hypot(a.x - b.x, a.y - b.y)) / g.dist))
      zoomTo(s, g.mx, g.my, { s: g.s, x: g.x, y: g.y })
      return
    }
    const d = drag.current
    if (!d) return
    if (Math.abs(e.clientX - d.px) + Math.abs(e.clientY - d.py) > 6) d.moved = true
    if (viewRef.current.s > 1.01) {
      setView(v => clamp({ s: v.s, x: d.x + (e.clientX - d.px), y: d.y + (e.clientY - d.py) }))
    }
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const wasPinch = pts.current.size === 2
    pts.current.delete(e.pointerId)
    if (pts.current.size < 2) gesture.current = null
    if (wasPinch || e.type === 'pointercancel') { drag.current = null; return }
    const d = drag.current
    drag.current = null
    if (!d || d.moved) return

    if (e.pointerType === 'mouse') {
      // desktop: a click toggles zoom at the pointer
      if (viewRef.current.s > 1.01) setView({ s: 1, x: 0, y: 0 })
      else zoomTo(TAP_ZOOM, e.clientX, e.clientY)
      return
    }
    // touch: double-tap toggles zoom
    const now = performance.now()
    const t = lastTap.current
    if (now - t.t < 300 && Math.abs(e.clientX - t.x) < 30 && Math.abs(e.clientY - t.y) < 30) {
      if (viewRef.current.s > 1.01) setView({ s: 1, x: 0, y: 0 })
      else zoomTo(TAP_ZOOM, e.clientX, e.clientY)
      lastTap.current = { t: 0, x: 0, y: 0 }
    } else {
      lastTap.current = { t: now, x: e.clientX, y: e.clientY }
    }
  }

  return (
    <div
      ref={box}
      className="relative h-full w-full flex-none snap-center snap-always overflow-hidden select-none"
      // not zoomed: the browser handles sideways swipes between photos; zoomed: every finger move pans
      style={{ touchAction: zoomed ? 'none' : 'pan-x', cursor: zoomed ? 'grab' : 'zoom-in' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={e => {
        if (!e.ctrlKey) return // trackpad pinch arrives as ctrl+wheel
        e.preventDefault()
        zoomTo(Math.max(1, Math.min(MAX_ZOOM, viewRef.current.s * Math.exp(-e.deltaY / 200))), e.clientX, e.clientY)
      }}
    >
      {near && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          draggable={false}
          decoding="async"
          className="absolute inset-0 h-full w-full object-contain will-change-transform"
          style={{
            transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.s})`,
            transition: gesture.current || drag.current ? 'none' : 'transform 0.25s ease-out',
          }}
        />
      )}
    </div>
  )
}
