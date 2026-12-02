'use client'

import { useCallback, useEffect, useRef } from 'react'

/**
 * Makes the phone/browser Back button (and iOS back-swipe) close an overlay instead of leaving the page.
 * While `open`, one history entry with the same URL is added; Back pops it and calls `close`.
 * Closing in the UI removes that entry again. Next.js's own history state is copied into the entry,
 * otherwise the App Router treats the pop as an external navigation and reloads the page.
 *
 * Call the returned `leaving()` right before navigating away from inside the overlay (e.g. a Checkout
 * link), so closing doesn't also step history back and undo that navigation.
 */
export function useBackToClose(open: boolean, close: () => void, key: string) {
  const closeRef = useRef(close)
  closeRef.current = close
  const pushed = useRef(false)
  const skipBack = useRef(false)

  useEffect(() => {
    if (!open) return
    window.history.pushState({ ...(window.history.state ?? {}), [key]: true }, '')
    pushed.current = true
    const onPop = () => {
      pushed.current = false
      closeRef.current()
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      if (pushed.current) {
        pushed.current = false
        if (!skipBack.current && window.history.state?.[key]) window.history.back()
      }
      skipBack.current = false
    }
  }, [open, key])

  return { leaving: useCallback(() => { skipBack.current = true }, []) }
}
