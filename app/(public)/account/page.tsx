'use client'

import Link from 'next/link'
import { ClerkFailed, ClerkLoading, Show, UserButton, useUser } from '@clerk/nextjs'
import { Package, Heart, MapPin, Mail } from 'lucide-react'
import { useAuthStuck } from '@/components/account/AuthFallback'

export default function AccountPage() {
  const stuck = useAuthStuck()
  return (
    <div className="min-h-[70svh] py-8 px-4">
      <div className="max-w-lg mx-auto">
        {stuck && <SignedOutCard note="Sign-in couldn't load right now. Reload the page to try again." />}
        {!stuck && <ClerkLoading>
          <div className="amz-card rounded-2xl p-8 space-y-4" aria-busy="true">
            <div className="h-6 w-40 mx-auto rounded bg-white/10 animate-pulse" />
            <div className="h-4 w-64 mx-auto rounded bg-white/5 animate-pulse" />
            <div className="h-12 rounded-xl bg-white/5 animate-pulse" />
          </div>
        </ClerkLoading>}
        <ClerkFailed>
          <SignedOutCard note="Sign-in couldn't load right now. Reload the page to try again." />
        </ClerkFailed>
        <Show when="signed-out">
          <SignedOutCard />
        </Show>

        <Show when="signed-in">
          <AccountDashboard />
        </Show>
      </div>
    </div>
  )
}

function SignedOutCard({ note }: { note?: string }) {
  return (
          <div className="amz-card rounded-2xl p-8 text-center">
            <h1 className="font-display text-2xl text-brand-navy mb-2">Your Account</h1>
            <p className="text-brand-muted text-sm mb-6">
              Sign in to track orders, manage your profile and sync saved items across devices.
            </p>
            {note && <p className="text-sm text-[#F3D27A] mb-4" role="status">{note}</p>}
            <Link
              href="/sign-in?redirect_url=%2Faccount"
              className="flex w-full h-12 items-center justify-center bg-[#D9A93F] text-[#0B0A09] rounded-xl font-semibold mb-3"
            >
              Sign in
            </Link>
            <Link href="/sign-up" className="text-[#F3D27A] text-sm">
              Create an account
            </Link>
            <div className="mt-8 pt-6 border-t border-white/10 text-left space-y-3">
              <p className="text-xs font-semibold text-brand-navy uppercase tracking-wider">Without signing in</p>
              <Link href="/saved" className="flex items-center gap-3 text-sm text-brand-muted hover:text-brand-red">
                <Heart size={16} /> View saved items (on this device)
              </Link>
              <Link href="/shop" className="flex items-center gap-3 text-sm text-brand-muted hover:text-brand-red">
                <Package size={16} /> Continue shopping
              </Link>
            </div>
          </div>
  )
}

function AccountDashboard() {
  const { user } = useUser()
  const email = user?.primaryEmailAddress?.emailAddress ?? ''

  return (
    <div className="space-y-4">
      <div className="amz-card rounded-2xl p-6 flex items-center justify-between">
        <div>
          <h1 className="font-display text-xl text-brand-navy">
            Hello, {user?.firstName ?? 'there'}
          </h1>
          <p className="text-brand-muted text-sm mt-1 flex items-center gap-1.5">
            <Mail size={14} /> {email}
          </p>
        </div>
        <UserButton />
      </div>

      <div className="amz-card rounded-2xl p-6 space-y-3">
        <h2 className="font-semibold text-brand-navy text-sm">Quick links</h2>
        <Link href="/saved" className="flex items-center gap-3 p-3 rounded-xl hover:bg-brand-cream transition-colors">
          <Heart size={18} className="text-brand-red" />
          <span className="text-sm text-brand-navy">Saved items</span>
        </Link>
        <Link href="/shop" className="flex items-center gap-3 p-3 rounded-xl hover:bg-brand-cream transition-colors">
          <Package size={18} className="text-brand-red" />
          <span className="text-sm text-brand-navy">Shop all products</span>
        </Link>
        <a href={`mailto:hello@amazora.com.au?subject=Order enquiry — ${email}`}
          className="flex items-center gap-3 p-3 rounded-xl hover:bg-brand-cream transition-colors">
          <MapPin size={18} className="text-brand-red" />
          <span className="text-sm text-brand-navy">Contact support about an order</span>
        </a>
      </div>

      <p className="text-center text-xs text-brand-muted/70 px-4">
        Order confirmations are sent to your checkout email. For order status, reply to your confirmation email or contact support with your order number.
      </p>
    </div>
  )
}
