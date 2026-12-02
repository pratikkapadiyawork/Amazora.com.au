'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Elements, ExpressCheckoutElement, useElements, useStripe } from '@stripe/react-stripe-js'
import { loadStripe } from '@stripe/stripe-js'
import type {
  ShippingRate,
  StripeExpressCheckoutElementConfirmEvent,
} from '@stripe/stripe-js'
import { toast } from 'sonner'
import { useCartStore } from '@/store/cartStore'
import type { CartItem } from '@/store/cartStore'
import { SHIPPING } from '@/lib/constants'
import { AU_STATES } from '@/types'
import type { PricedOrder } from '@/lib/checkout-pricing'
import { cartLinesForQuote } from '@/lib/checkout-quote-client'

const KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? ''
const stripePromise = KEY ? loadStripe(KEY) : null

const FREE_SHIPPING_FROM = 99
const cents = (n: number) => Math.round(n * 100)

/** Delivery options offered in the Apple Pay sheet, priced like checkout (standard is free over A$99). */
function shippingRates(quote: PricedOrder): ShippingRate[] {
  const freeStandard = quote.subtotal - quote.discount >= FREE_SHIPPING_FROM
  return SHIPPING.map(opt => ({
    id: opt.id,
    displayName: opt.label,
    amount: opt.id === 'standard' && freeStandard ? 0 : cents(opt.price),
    deliveryEstimate: opt.days,
  }))
}

/** Apple Pay's state can be "QLD" or "Queensland"; checkout stores the short code. */
function stateCode(raw?: string | null) {
  const s = (raw ?? '').trim()
  const hit = AU_STATES.find(x => x.value === s.toUpperCase() || x.label.toLowerCase() === s.toLowerCase())
  return hit?.value ?? s
}

interface Props {
  items: CartItem[]
  quote: PricedOrder | null
  couponCode?: string
}

/**
 * One-tap Apple Pay at the top of checkout (Stripe Express Checkout Element).
 * Apple Pay collects the email, phone, delivery address and delivery option, then we create the
 * order through the same /api/checkout/create-intent route as the normal checkout (server prices it).
 * Hidden entirely on devices without Apple Pay.
 */
export function ExpressCheckout({ items, quote, couponCode }: Props) {
  if (!stripePromise || !quote || items.length === 0) return null
  // amount shown in the Apple Pay sheet before a delivery option is picked: standard delivery
  const initial = cents(quote.subtotal - quote.discount) + (shippingRates(quote)[0]?.amount ?? 0)

  return (
    <Elements
      stripe={stripePromise}
      options={{
        mode: 'payment',
        amount: initial,
        currency: 'aud',
        appearance: { theme: 'night', variables: { colorPrimary: '#D9A93F', borderRadius: '12px' } },
      }}
    >
      <ExpressInner items={items} quote={quote} couponCode={couponCode} />
    </Elements>
  )
}

function ExpressInner({ items, quote, couponCode }: { items: CartItem[]; quote: PricedOrder; couponCode?: string }) {
  const stripe = useStripe()
  const elements = useElements()
  const router = useRouter()
  const clearCart = useCartStore(s => s.clearCart)
  // 'loading' keeps the button laid out but invisible until Stripe reports what this device supports
  const [status, setStatus] = useState<'loading' | 'yes' | 'no'>('loading')
  const rates = useMemo(() => shippingRates(quote), [quote])
  const goods = cents(quote.subtotal - quote.discount)

  const onConfirm = async (event: StripeExpressCheckoutElementConfirmEvent) => {
    if (!stripe || !elements) return
    const { error: submitError } = await elements.submit()
    if (submitError) {
      event.paymentFailed({ reason: 'fail' })
      return
    }

    const ship = event.shippingAddress
    const addr = ship?.address
    const fullName = (ship?.name || event.billingDetails?.name || '').trim()
    const [firstName, ...rest] = fullName.split(/\s+/)
    const form = {
      email:     event.billingDetails?.email ?? '',
      phone:     event.billingDetails?.phone ?? '',
      firstName: firstName ?? '',
      lastName:  rest.join(' ') || firstName || '',
      address1:  addr?.line1 ?? '',
      address2:  addr?.line2 ?? '',
      city:      addr?.city ?? '',
      state:     stateCode(addr?.state),
      postcode:  addr?.postal_code ?? '',
      country:   addr?.country ?? 'AU',
    }

    try {
      const res = await fetch('/api/checkout/create-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cartLinesForQuote(items),
          form,
          shipping: event.shippingRate?.id ?? 'standard',
          coupon: couponCode,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.clientSecret || !data.orderId) {
        const message = data.error ?? 'Could not start payment'
        event.paymentFailed({ reason: 'fail', message })
        toast.error(message)
        return
      }

      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        clientSecret: data.clientSecret,
        confirmParams: { return_url: `${window.location.origin}/order/${data.orderId}?paid=1` },
        redirect: 'if_required',
      })
      if (error) {
        toast.error(error.message ?? 'Payment failed')
        return
      }
      if (paymentIntent?.status === 'succeeded' || paymentIntent?.status === 'processing') {
        clearCart()
        router.push(`/order/${data.orderId}?paid=1`)
      }
    } catch {
      event.paymentFailed({ reason: 'fail' })
      toast.error('Something went wrong. Please try again.')
    }
  }

  return (
    <div
      className={status === 'no' ? 'hidden' : 'space-y-3'}
      style={status === 'loading' ? { visibility: 'hidden', height: 0, overflow: 'hidden' } : undefined}
      aria-hidden={status !== 'yes'}
    >
      <ExpressCheckoutElement
        options={{
          paymentMethods: { applePay: 'always', googlePay: 'never', link: 'never', paypal: 'never', amazonPay: 'never', klarna: 'never' },
          buttonType: { applePay: 'buy' },
          buttonTheme: { applePay: 'white' },
          buttonHeight: 48,
        }}
        onReady={({ availablePaymentMethods }) => setStatus(availablePaymentMethods?.applePay ? 'yes' : 'no')}
        onClick={event =>
          event.resolve({
            emailRequired: true,
            phoneNumberRequired: true,
            shippingAddressRequired: true,
            allowedShippingCountries: ['AU'],
            shippingRates: rates,
          })
        }
        onShippingAddressChange={event => {
          if (event.address.country && event.address.country !== 'AU') event.reject()
          else event.resolve({ shippingRates: rates })
        }}
        onShippingRateChange={event => {
          elements?.update({ amount: goods + event.shippingRate.amount })
          event.resolve()
        }}
        onConfirm={onConfirm}
      />
      <div className="flex items-center gap-3 text-xs text-brand-muted">
        <span className="h-px flex-1 bg-white/10" />
        or continue to checkout
        <span className="h-px flex-1 bg-white/10" />
      </div>
    </div>
  )
}
