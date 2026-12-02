'use client'

import { useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { useCartStore } from '@/store/cartStore'

export function ClearCartOnSuccess() {
  const params = useSearchParams()
  const clearCart = useCartStore(s => s.clearCart)

  useEffect(() => {
    // Stripe adds redirect_status=failed when a redirect payment (e.g. 3-D Secure) fails: keep the cart then
    if (params.get('paid') === '1' && params.get('redirect_status') !== 'failed') clearCart()
  }, [params, clearCart])

  return null
}
