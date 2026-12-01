'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ClerkFailed, ClerkLoading, useAuth } from '@clerk/nextjs'
import { Heart, Package } from 'lucide-react'

/**
 * Shown while the Clerk sign-in widget loads, and instead of it if Clerk can't load
 * (slow network, blocked script). Without this the page stayed an empty black screen.
 */
/** true when Clerk still hasn't loaded after `ms` (blocked or very slow script; Clerk never reports that as failed) */
export function useAuthStuck(ms = 8000) {
  const { isLoaded } = useAuth()
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    if (isLoaded) return
    const t = window.setTimeout(() => setStuck(true), ms)
    return () => window.clearTimeout(t)
  }, [isLoaded, ms])
  return stuck && !isLoaded
}

export function AuthFallback() {
  const stuck = useAuthStuck()
  if (stuck) return <FailedCard />
  return (
    <>
      <ClerkLoading>
        <div className="w-full max-w-[400px] rounded-2xl border border-[#D9A93F]/20 bg-[#141210] p-8" aria-busy="true" aria-live="polite">
          <div className="mx-auto h-6 w-40 rounded bg-white/10 animate-pulse" />
          <div className="mx-auto mt-3 h-4 w-56 rounded bg-white/5 animate-pulse" />
          <div className="mt-8 h-11 rounded-xl bg-white/5 animate-pulse" />
          <div className="mt-3 h-11 rounded-xl bg-white/5 animate-pulse" />
          <p className="mt-6 text-center text-sm text-[#A99F8C]">Loading sign-in…</p>
        </div>
      </ClerkLoading>
      <ClerkFailed>
        <FailedCard />
      </ClerkFailed>
    </>
  )
}

function FailedCard() {
  return (
        <div className="w-full max-w-[400px] rounded-2xl border border-[#D9A93F]/25 bg-[#141210] p-8 text-center">
          <h1 className="font-display text-2xl text-[#F4ECDC]">Sign-in didn&apos;t load</h1>
          <p className="mt-2 text-sm text-[#A99F8C]">
            Check your connection and reload the page. You can keep shopping and check out without an account.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 h-12 w-full rounded-xl bg-[#D9A93F] font-semibold text-[#0B0A09]"
          >
            Reload
          </button>
          <div className="mt-5 flex justify-center gap-6 text-sm">
            <Link href="/saved" className="flex items-center gap-1.5 text-[#F3D27A]"><Heart size={15} /> Saved items</Link>
            <Link href="/shop" className="flex items-center gap-1.5 text-[#F3D27A]"><Package size={15} /> Shop</Link>
          </div>
        </div>
  )
}
