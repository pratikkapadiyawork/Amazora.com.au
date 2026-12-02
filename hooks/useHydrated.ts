'use client'

import { useSyncExternalStore } from 'react'

const noop = () => () => {}

/**
 * false on the server and during hydration, true afterwards.
 * Use it for values that only exist in the browser (cart/wishlist counts saved in localStorage),
 * so the first client render matches the server HTML (avoids React hydration error #418).
 */
export function useHydrated() {
  return useSyncExternalStore(noop, () => true, () => false)
}
