/**
 * Smoothly scroll to the top of the page. Uses the Lenis instance when desktop smooth scrolling is on
 * (it owns the scroll position there), otherwise the browser's own smooth scroll.
 */
export function scrollToTop() {
  const lenis = (window as unknown as { __lenis?: { scrollTo: (t: number, o?: object) => void } }).__lenis
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (lenis) lenis.scrollTo(0, { immediate: reduce })
  else window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
}

/**
 * onClick for links to "/": Next.js ignores a link to the page you are already on, so on the
 * homepage the logo and Home tab would do nothing. There they scroll back to the top instead.
 */
export function homeLinkClick(e: React.MouseEvent<HTMLAnchorElement>) {
  if (window.location.pathname !== '/') return
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
  e.preventDefault()
  scrollToTop()
}
